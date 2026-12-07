"use client";

import { useCallback } from "react";
import { useToast } from "@/components/ui/Toast";
import { ApiError, messageErreur } from "@/lib/api";

/** Réseau coupé ou serveur indisponible : l'action peut être retentée telle quelle. */
export function echecReessayable(erreur: unknown): boolean {
  return erreur instanceof ApiError && (erreur.status === 0 || erreur.status >= 500);
}

/**
 * Toast d'échec d'une action sur un RDV (E-Etats) :
 * - réseau ou serveur indisponible : « Échec de l’enregistrement. Vos données sont conservées. » + « Réessayer » ;
 * - version périmée (409) : message du serveur, et la liste est actualisée (invalidation par la mutation) ;
 * - autre refus (403, 409…) : message du serveur.
 */
export function useSignalerEchec(): (erreur: unknown, reessayer: () => void) => void {
  const { show } = useToast();
  return useCallback(
    (erreur: unknown, reessayer: () => void) => {
      if (echecReessayable(erreur)) {
        show({
          kind: "erreur",
          message: (
            <>
              <strong>Échec de l’enregistrement.</strong> Vos données sont conservées.
            </>
          ),
          action: { label: "Réessayer", onAction: reessayer },
        });
      } else if (erreur instanceof ApiError && erreur.versionPerimee) {
        show({ kind: "erreur", message: `${messageErreur(erreur)} La journée a été actualisée.` });
      } else {
        show({ kind: "erreur", message: messageErreur(erreur) });
      }
    },
    [show],
  );
}

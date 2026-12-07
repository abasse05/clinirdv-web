"use client";

import { useCallback } from "react";
import { useToast } from "@/components/ui/Toast";
import { ApiError, messageErreur } from "@/lib/api";
import { nomPatient } from "@/lib/format";
import { useArrivee } from "@/lib/query/mutations";
import type { RendezVous } from "@/lib/types";

/**
 * « Patient arrivé » avec ses messages :
 * - succès : « Ouattara Seydou est en salle d’attente. » + « Annuler » (retire l'arrivée, version renvoyée par le serveur) ;
 * - 409 (modifié ailleurs, déjà arrivé…) : message du serveur ; la liste est rafraîchie par la mutation ;
 * - réseau ou serveur indisponible : « Échec de l’enregistrement. » + « Réessayer ».
 * `mutateAsync` (et non les rappels de `mutate`) : chaque clic garde ses messages, même si la secrétaire
 * enchaîne deux arrivées avant la réponse du premier.
 */
export function useNoterArrivee(): (rdv: RendezVous) => void {
  const { marquer, annuler } = useArrivee();
  const { show } = useToast();
  const marquerAsync = marquer.mutateAsync;
  const annulerAsync = annuler.mutateAsync;

  const signalerEchec = useCallback(
    (erreur: unknown, reessayer: () => void) => {
      if (erreur instanceof ApiError && (erreur.status === 0 || erreur.status >= 500)) {
        show({
          kind: "erreur",
          message: (
            <>
              <strong>Échec de l’enregistrement.</strong> Vos données sont conservées.
            </>
          ),
          action: { label: "Réessayer", onAction: reessayer },
        });
      } else {
        show({ kind: "erreur", message: messageErreur(erreur) });
      }
    },
    [show],
  );

  const annulerArrivee = useCallback(
    function annulerArrivee(rdv: RendezVous) {
      annulerAsync(rdv).then(
        (maj) =>
          show({
            message: (
              <>
                Arrivée de <strong>{nomPatient(maj.patient)}</strong> annulée.
              </>
            ),
          }),
        (erreur: unknown) => signalerEchec(erreur, () => annulerArrivee(rdv)),
      );
    },
    [annulerAsync, show, signalerEchec],
  );

  return useCallback(
    function marquerArrivee(rdv: RendezVous) {
      marquerAsync(rdv).then(
        (maj) =>
          show({
            message: (
              <>
                <strong>{nomPatient(maj.patient)}</strong> est en salle d’attente.
              </>
            ),
            action: { label: "Annuler", onAction: () => annulerArrivee(maj) },
          }),
        (erreur: unknown) => signalerEchec(erreur, () => marquerArrivee(rdv)),
      );
    },
    [marquerAsync, show, signalerEchec, annulerArrivee],
  );
}

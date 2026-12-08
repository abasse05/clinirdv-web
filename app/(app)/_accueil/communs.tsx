"use client";

import { type UseQueryResult } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { ErrorState, Notice } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { ApiError, messageErreur } from "@/lib/api";
import { formatHeure } from "@/lib/format";

/*
 * Blocs communs aux tableaux de bord (secrétariat, médecin) : erreur de chargement, bandeau hors connexion,
 * signalement d'une actualisation impossible.
 */

/** Erreur de chargement sans données en cache (E-Etats) : message, code support, « Réessayer ». */
/** Panneau `surface` à filet des tableaux de bord (sections, erreurs, états vides). */
export const PANNEAU = "rounded-panneau bg-surface p-[22px] shadow-[inset_0_0_0_1px_var(--filet)]";

export function ErreurChargement({
  titre,
  prefixe,
  erreur,
  enCours,
  onReessayer,
}: {
  titre: string;
  prefixe: string;
  erreur: unknown;
  enCours: boolean;
  onReessayer: () => void;
}) {
  const status = erreur instanceof ApiError ? erreur.status : 0;
  return (
    <ErrorState
      title={titre}
      description={messageErreur(erreur)}
      code={`ERR-${prefixe}-${status}`}
      icon={status === 403 ? "lock" : "alert"}
      action={
        <Button variant="secondaire" loading={enCours} loadingLabel="Nouvel essai…" onClick={onReessayer}>
          Réessayer
        </Button>
      }
    />
  );
}

/**
 * Bandeau E-Etats : heure des données affichées (dernier chargement réussi).
 * `sansDonnees` : phrase affichée si rien n'a encore été chargé.
 */
export function BandeauHorsLigne({
  misAJour,
  sansDonnees = "Les rendez-vous s’afficheront au retour du réseau.",
}: {
  misAJour: number;
  sansDonnees?: string;
}) {
  return (
    <Notice ton="hors-ligne" titre="Hors connexion.">
      {misAJour > 0 ? `Données de ${formatHeure(new Date(misAJour))}. Les modifications reprendront au retour du réseau.` : sansDonnees}
    </Notice>
  );
}

/** Échec d'une actualisation alors que des données sont affichées : toast « Réessayer », une fois par échec. */
export function useSignalerEchecActualisation(requete: UseQueryResult<unknown>) {
  const { show } = useToast();
  const dernierSignale = useRef(0);
  const { isRefetchError, errorUpdatedAt, error, refetch } = requete;
  useEffect(() => {
    if (!isRefetchError || errorUpdatedAt === dernierSignale.current) return;
    dernierSignale.current = errorUpdatedAt;
    show({
      kind: "erreur",
      message: (
        <>
          <strong>Actualisation impossible.</strong> {messageErreur(error)}
        </>
      ),
      action: { label: "Réessayer", onAction: () => void refetch() },
    });
  }, [isRefetchError, errorUpdatedAt, error, refetch, show]);
}

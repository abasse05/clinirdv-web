"use client";

import { useCallback } from "react";
import { useToast } from "@/components/ui/Toast";
import { nomPatient } from "@/lib/format";
import { useStatutRdv } from "@/lib/query/mutations";
import type { AnnulerRendezVous, RendezVous } from "@/lib/types";
import { echecReessayable, useSignalerEchec } from "./useSignalerEchec";

export type ActionEnCours = "honorer" | "absent" | "annuler" | null;

/**
 * Actions de statut d'un RDV avec leurs messages (maquette E-Etats) :
 * - succès : « Koffi Ange est marqué honoré. » + « Annuler » → restauration (version renvoyée par le serveur) ;
 * - échec : voir `useSignalerEchec` (« Réessayer » si réseau ou serveur indisponible).
 * Aucun message n'annonce l'envoi d'un SMS : la demande est seulement enregistrée.
 * `mutateAsync` (et non les rappels de `mutate`) : chaque action garde ses messages, même enchaînées.
 */
export function useActionsRdv() {
  const { honorer, absent, annuler, restaurer } = useStatutRdv();
  const { show } = useToast();
  const signalerEchec = useSignalerEchec();
  const honorerAsync = honorer.mutateAsync;
  const absentAsync = absent.mutateAsync;
  const annulerAsync = annuler.mutateAsync;
  const restaurerAsync = restaurer.mutateAsync;

  const restaurerStatut = useCallback(
    function restaurerStatut(rdv: RendezVous) {
      restaurerAsync(rdv).then(
        (maj) =>
          show({
            message: (
              <>
                Statut de <strong>{nomPatient(maj.patient)}</strong> rétabli.
              </>
            ),
          }),
        (erreur: unknown) => signalerEchec(erreur, () => restaurerStatut(rdv)),
      );
    },
    [restaurerAsync, show, signalerEchec],
  );

  const succes = useCallback(
    (maj: RendezVous, message: React.ReactNode) =>
      show({ message, action: { label: "Annuler", onAction: () => restaurerStatut(maj) } }),
    [show, restaurerStatut],
  );

  const marquerHonore = useCallback(
    function marquerHonore(rdv: RendezVous) {
      honorerAsync(rdv).then(
        (maj) =>
          succes(
            maj,
            <>
              <strong>{nomPatient(maj.patient)}</strong> est marqué honoré.
            </>,
          ),
        (erreur: unknown) => signalerEchec(erreur, () => marquerHonore(rdv)),
      );
    },
    [honorerAsync, succes, signalerEchec],
  );

  const marquerAbsent = useCallback(
    function marquerAbsent(rdv: RendezVous) {
      absentAsync(rdv).then(
        (maj) =>
          succes(
            maj,
            <>
              <strong>{nomPatient(maj.patient)}</strong> est marqué absent.
            </>,
          ),
        (erreur: unknown) => signalerEchec(erreur, () => marquerAbsent(rdv)),
      );
    },
    [absentAsync, succes, signalerEchec],
  );

  /**
   * Annulation depuis `CancelDialog` : `false` si l'échec est réessayable (la fenêtre reste ouverte,
   * saisie conservée), `true` sinon (succès, ou refus du serveur : la fenêtre se ferme).
   */
  const annulerRdv = useCallback(
    async function annulerRdv(rdv: RendezVous, demande: AnnulerRendezVous): Promise<boolean> {
      try {
        const maj = await annulerAsync({ id: rdv.id, version: rdv.version, demande });
        succes(
          maj,
          <>
            Rendez-vous de <strong>{nomPatient(maj.patient)}</strong> annulé.
          </>,
        );
        return true;
      } catch (erreur) {
        signalerEchec(erreur, () => void annulerRdv(rdv, demande));
        return !echecReessayable(erreur);
      }
    },
    [annulerAsync, succes, signalerEchec],
  );

  /** Action en cours sur ce RDV, pour `AppointmentActions enCours`. */
  const enCoursPour = (id: string): ActionEnCours =>
    honorer.isPending && honorer.variables?.id === id
      ? "honorer"
      : absent.isPending && absent.variables?.id === id
        ? "absent"
        : annuler.isPending && annuler.variables?.id === id
          ? "annuler"
          : null;

  return { marquerHonore, marquerAbsent, annulerRdv, enCoursPour };
}

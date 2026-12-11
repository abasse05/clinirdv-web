"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@/components/icons/Icon";
import { AppointmentActions } from "@/components/rdv/AppointmentActions";
import { ArrivalBadge } from "@/components/rdv/AppointmentCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatAge, formatDateSimple, formatJourMois, formatPlage, nomMedecin, nomPatient } from "@/lib/format";
import { lienPatients } from "@/lib/patients";
import { formatInternational } from "@/lib/phone";
import { requetes } from "@/lib/query/requetes";
import { STATUT_LIBELLES, type RendezVous } from "@/lib/types";
import { visitePrecedente } from "./journeeMedecin";
import type { useActionsRdv } from "./useActionsRdv";

export const ACCUEIL = "/";

/** Lien vers la fiche du patient (écran Patients). */
export const lienFiche = (patientId: string) => lienPatients({ patient: patientId });

/**
 * Visite honorée précédant ce RDV : `date` (« 12 août 2026 ») ou `null` (première visite) ;
 * `texte` vaut « … » pendant le chargement et « Indisponible » en cas d'erreur.
 */
export function useDerniereVisite(rdv: RendezVous): { date: string | null; texte: string } {
  const historique = useQuery(requetes.historiquePatient(rdv.patient.id));
  const visite = visitePrecedente(historique.data, rdv);
  if (visite === undefined) return { date: null, texte: historique.isError ? "Indisponible" : "…" };
  if (!visite) return { date: null, texte: "Première visite" };
  const date = formatDateSimple(visite.debut);
  return { date, texte: date };
}

/**
 * Détail d'un RDV sur mobile (maquette M-Mobile 02) : carte d'en-tête, motif, dernière visite, « Pris par »,
 * fiche du patient, puis les actions de statut (sans « Reprogrammer » : le médecin passe par le secrétariat).
 * Bloc propre aux écrans (pas un composant du kit) ; ouvert par `?rdv=<id>` (« Ma journée », Agenda).
 * - `retour` : lien du haut (« Ma journée » par défaut) ;
 * - `avecMedecin` : ligne « Médecin » (secrétariat, agenda de tous les médecins) ;
 * - `arrivee` : bouton « Patient arrivé » (secrétariat), au-dessus des actions de statut ;
 * - `onReprogrammer` : bouton « Reprogrammer » (secrétariat, Admin, RDV encore déplaçable).
 */
export function DetailRendezVous({
  rdv,
  maintenant,
  actions,
  retour = { href: ACCUEIL, libelle: "Ma journée" },
  avecMedecin = false,
  arrivee,
  onReprogrammer,
}: {
  rdv: RendezVous;
  maintenant: Date;
  actions: ReturnType<typeof useActionsRdv>;
  retour?: { href: string; libelle: string };
  avecMedecin?: boolean;
  arrivee?: React.ReactNode;
  onReprogrammer?: () => void;
}) {
  const derniereVisite = useDerniereVisite(rdv);
  const sexe = rdv.patient.sexe === "Femme" ? "Femme" : "Homme";

  return (
    <div className="flex flex-col gap-3.5 px-5 pt-3">
      <Link href={retour.href} className="-ml-1 inline-flex h-11 items-center gap-1 self-start font-bold text-encre">
        <Icon name="chevronLeft" size={18} strokeWidth={2.2} />
        {retour.libelle}
      </Link>

      <section aria-labelledby="titre-detail-rdv" className="rounded-panneau bg-accent-pale p-[18px] text-encre">
        <div className="flex items-center justify-between gap-3">
          <p className="font-titre text-chiffre font-extrabold leading-tight">{formatPlage(rdv.debut, rdv.fin)}</p>
          <StatusBadge statut={rdv.statut} size="md" />
        </div>
        <h1 id="titre-detail-rdv" className="mb-0.5 mt-2 text-balance break-words font-titre text-titre-ecran font-extrabold">
          {nomPatient(rdv.patient)}
        </h1>
        <p className="text-detail text-texte-3">
          {sexe} · {formatAge(rdv.patient.dateNaissance, maintenant)} · <span className="whitespace-nowrap">{formatInternational(rdv.patient.telephone)}</span>
        </p>
        {rdv.statut === "Planifie" && rdv.arriveLe && <ArrivalBadge arriveLe={rdv.arriveLe} className="mt-2" />}
      </section>

      <dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-2.5 px-1 text-corps">
        {avecMedecin && (
          <>
            <dt className="text-texte-2">Médecin</dt>
            <dd>
              {nomMedecin(rdv.medecin)} · {rdv.medecin.specialite}
            </dd>
          </>
        )}
        <dt className="text-texte-2">Motif</dt>
        <dd>
          {rdv.motif}
          {rdv.precisions && <span className="block text-detail text-texte-2">{rdv.precisions}</span>}
        </dd>
        <dt className="text-texte-2">Dernière visite</dt>
        <dd>
          {derniereVisite.texte}
          {derniereVisite.date && ` · ${STATUT_LIBELLES.Honore.toLowerCase()}`}
        </dd>
        <dt className="text-texte-2">Pris par</dt>
        <dd>
          {rdv.creePar}, le {formatJourMois(rdv.creeLe)}
        </dd>
        {rdv.statut === "Annule" && rdv.commentaireAnnulation && (
          <>
            <dt className="text-texte-2">Annulation</dt>
            <dd>{rdv.commentaireAnnulation}</dd>
          </>
        )}
      </dl>

      <Link href={lienFiche(rdv.patient.id)} className="inline-flex min-h-11 items-center self-start px-1 text-corps font-bold text-action underline underline-offset-2">
        Voir la fiche du patient
      </Link>

      <section aria-labelledby="titre-statut" className="mt-1 flex flex-col gap-2">
        <h2 id="titre-statut" className="px-1 text-detail font-bold uppercase tracking-wider text-texte-2">
          Mettre à jour le statut
        </h2>
        {arrivee}
        <AppointmentActions
          rdv={rdv}
          maintenant={maintenant}
          enCours={actions.enCoursPour(rdv.id)}
          onHonorer={() => actions.marquerHonore(rdv)}
          onAbsent={() => actions.marquerAbsent(rdv)}
          onAnnuler={(demande) => actions.annulerRdv(rdv, demande)}
          onReprogrammer={onReprogrammer}
        />
      </section>
    </div>
  );
}

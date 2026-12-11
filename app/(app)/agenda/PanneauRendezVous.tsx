"use client";

import Link from "next/link";
import { Icon } from "@/components/icons/Icon";
import { AppointmentActions } from "@/components/rdv/AppointmentActions";
import { ArrivalBadge } from "@/components/rdv/AppointmentCard";
import { Button, buttonClasses } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDateLongue, formatDateTitre, formatHeure, formatJour, formatJourMois, nomMedecin, nomPatient } from "@/lib/format";
import { formatInternational } from "@/lib/phone";
import { refusArrivee } from "@/lib/regles-rdv";
import { STATUT_LIBELLES, type RendezVous } from "@/lib/types";
import { lienFiche, useDerniereVisite } from "../_accueil/DetailRendezVous";
import type { useActionsRdv } from "../_accueil/useActionsRdv";

/**
 * « Patient arrivé » (Secrétaire, Admin) : seulement si la règle l'autorise (RDV planifié, du jour, patient pas encore
 * arrivé). Le toast propose « Annuler » ; un double-clic ne note pas l'arrivée deux fois.
 */
export function BoutonArrivee({
  rdv,
  aujourdhui,
  onArrivee,
  taille = "lg",
}: {
  rdv: RendezVous;
  aujourdhui: string;
  onArrivee: (rdv: RendezVous) => void;
  taille?: "md" | "lg";
}) {
  if (refusArrivee(rdv, true, aujourdhui) !== null) return null;
  return (
    <Button
      variant="principal"
      size={taille}
      fullWidth
      icon={<Icon name="user" strokeWidth={2.4} />}
      aria-label={`Patient arrivé : ${nomPatient(rdv.patient)}`}
      onClick={(e) => {
        if (e.detail > 1) return;
        onArrivee(rdv);
      }}
    >
      Patient arrivé
    </Button>
  );
}

/** Reprogrammation proposée pour un RDV (Secrétaire, Admin, RDV déplaçable) : lien vers l'assistant et créneaux proches. */
export type Reprogrammation = {
  /** Assistant de prise de RDV en mode reprogrammation, étape créneau. */
  lien: string;
  /** Prochains créneaux libres du même médecin (semaine affichée), chacun menant à la confirmation. */
  proposes: { debut: string; href: string }[];
};

/** Bloc « Reprogrammer — prochains créneaux libres » (C-Bureau-Agenda). */
function BlocReprogrammer({ reprogrammation }: { reprogrammation: Reprogrammation }) {
  return (
    <section aria-labelledby="titre-reprogrammer" className="flex flex-col gap-2">
      <h3 id="titre-reprogrammer" className="text-detail font-bold uppercase tracking-wider text-texte-2">
        Reprogrammer — prochains créneaux libres
      </h3>
      {reprogrammation.proposes.length > 0 ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-2">
          {reprogrammation.proposes.map((c) => (
            <li key={c.debut}>
              <Link
                href={c.href}
                aria-label={`Déplacer au ${formatDateLongue(c.debut)} à ${formatHeure(c.debut)}`}
                className={buttonClasses({ variant: "secondaire", size: "sm", fullWidth: true, className: "whitespace-nowrap" })}
              >
                {formatJour(c.debut).court} {formatJour(c.debut).numero} · {formatHeure(c.debut)}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-corps text-texte-2">Aucun créneau libre avec ce médecin cette semaine.</p>
      )}
      <Link href={reprogrammation.lien} className="inline-flex min-h-11 items-center self-start text-corps font-bold text-action underline underline-offset-2">
        Choisir un autre créneau…
      </Link>
    </section>
  );
}

/**
 * Détail d'un RDV à droite de l'agenda, sur ordinateur (C-Bureau-Agenda) : en-tête accent pâle (statut, fermer,
 * nom, date et médecin), motif, téléphone, dernière visite, « Pris par », arrivée, actions de statut et, pour le
 * secrétariat et l'Admin, « Reprogrammer » avec les prochains créneaux libres du médecin.
 */
export function PanneauRendezVous({
  rdv,
  maintenant,
  aujourdhui,
  actions,
  lienFermer,
  onArrivee,
  reprogrammation,
}: {
  rdv: RendezVous;
  maintenant: Date;
  aujourdhui: string;
  actions: ReturnType<typeof useActionsRdv>;
  lienFermer: string;
  /** Absent pour le médecin (il ne note pas les arrivées). */
  onArrivee?: (rdv: RendezVous) => void;
  /** Absent pour le médecin, ou si le RDV ne peut plus être déplacé (`refusReprogrammation`). */
  reprogrammation?: Reprogrammation | null;
}) {
  const derniereVisite = useDerniereVisite(rdv);
  return (
    <aside aria-labelledby="titre-panneau-rdv" className="overflow-hidden rounded-panneau bg-surface shadow-[inset_0_0_0_1px_var(--filet)]">
      <div className="bg-accent-pale px-6 py-[22px] text-encre">
        <div className="flex items-center justify-between gap-3">
          <StatusBadge statut={rdv.statut} size="md" />
          <Link href={lienFermer} scroll={false} aria-label="Fermer le détail" className={buttonClasses({ variant: "fantome", size: "sm", className: "w-11 px-0" })}>
            <Icon name="close" size={18} strokeWidth={2.2} />
          </Link>
        </div>
        <h2 id="titre-panneau-rdv" className="mb-0.5 mt-3.5 text-balance break-words font-titre text-titre-ecran font-extrabold">
          {nomPatient(rdv.patient)}
        </h2>
        <p className="text-corps text-texte-3">
          {formatDateTitre(rdv.debut)}, {formatHeure(rdv.debut)} · {nomMedecin(rdv.medecin)}
        </p>
        {rdv.statut === "Planifie" && rdv.arriveLe && <ArrivalBadge arriveLe={rdv.arriveLe} className="mt-2" />}
      </div>

      <div className="flex flex-col gap-4 px-6 py-5">
        <dl className="grid grid-cols-[112px_minmax(0,1fr)] gap-x-3 gap-y-2 text-corps">
          <dt className="font-bold">Motif</dt>
          <dd>
            {rdv.motif}
            {rdv.precisions && <span className="block text-detail text-texte-2">{rdv.precisions}</span>}
          </dd>
          <dt className="font-bold">Téléphone</dt>
          <dd>
            <a href={`tel:${rdv.patient.telephone}`} className="whitespace-nowrap text-action underline underline-offset-2">
              {formatInternational(rdv.patient.telephone)}
            </a>
          </dd>
          <dt className="font-bold">Dernière visite</dt>
          <dd>
            {derniereVisite.texte}
            {derniereVisite.date && ` · ${STATUT_LIBELLES.Honore.toLowerCase()}`}
          </dd>
          <dt className="font-bold">Pris par</dt>
          <dd>
            {rdv.creePar}, le {formatJourMois(rdv.creeLe)}
          </dd>
          {rdv.statut === "Annule" && rdv.commentaireAnnulation && (
            <>
              <dt className="font-bold">Annulation</dt>
              <dd>{rdv.commentaireAnnulation}</dd>
            </>
          )}
        </dl>

        {onArrivee && <BoutonArrivee rdv={rdv} aujourdhui={aujourdhui} onArrivee={onArrivee} taille="md" />}
        <AppointmentActions
          rdv={rdv}
          maintenant={maintenant}
          enCours={actions.enCoursPour(rdv.id)}
          onHonorer={() => actions.marquerHonore(rdv)}
          onAbsent={() => actions.marquerAbsent(rdv)}
          onAnnuler={(demande) => actions.annulerRdv(rdv, demande)}
        />
        {reprogrammation && <BlocReprogrammer reprogrammation={reprogrammation} />}
        <Link href={lienFiche(rdv.patient.id)} className="inline-flex min-h-11 items-center self-start text-corps font-bold text-action underline underline-offset-2">
          Voir la fiche du patient
        </Link>
      </div>
    </aside>
  );
}

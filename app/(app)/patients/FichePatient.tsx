"use client";

import Link from "next/link";
import type { UseQueryResult } from "@tanstack/react-query";
import { Icon } from "@/components/icons/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { Button, buttonClasses } from "@/components/ui/Button";
import { ErrorState, Notice, Skeleton, SkeletonList } from "@/components/ui/States";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ApiError, messageErreur } from "@/lib/api";
import { lienAgenda } from "@/lib/agenda";
import { lienPriseRdv } from "@/lib/prise-rdv";
import { cn } from "@/lib/cn";
import { formatAge, formatCompte, formatDateSimple, formatDateTitre, formatHeure, nomMedecin, nomPatient } from "@/lib/format";
import { jourIso } from "@/lib/horloge";
import { lienModifierPatient, lienPatients } from "@/lib/patients";
import { formatInternational } from "@/lib/phone";
import type { HistoriquePatient, Patient, RendezVous } from "@/lib/types";
import { ErreurChargement } from "../_accueil/communs";

/*
 * Fiche d'un patient (P-Mobile 03, P-Bureau, BL-Patients) : en-tête sur fond structure (nom, sexe, âge, naissance,
 * actions), informations, prochains rendez-vous et historique (GET /api/patients/{id}/historique).
 * - "ecran" (mobile) : plein écran, retour vers la liste, « Appeler » et « Nouveau RDV » ;
 * - "panneau" (ordinateur) : à droite de la liste, bouton de fermeture, « Modifier » et « Nouveau RDV ».
 * Médecin : lecture seule (ni « Modifier » ni « Nouveau RDV »), ses seuls RDV avec ce patient.
 */

const TAILLE_HISTORIQUE = 20;

/** Lien d'un RDV vers son détail dans l'agenda (vue jour du RDV). */
const lienRdv = (r: RendezVous) => lienAgenda({ date: jourIso(new Date(r.debut)), vue: "jour", medecin: null, rdv: r.id });

/** RDV planifiés à venir (du plus proche au plus lointain) et historique (le reste, du plus récent au plus ancien). */
function repartir(rdvs: RendezVous[], maintenant: Date): { prochains: RendezVous[]; passes: RendezVous[] } {
  const t = maintenant.getTime();
  const prochains = rdvs.filter((r) => r.statut === "Planifie" && Date.parse(r.debut) >= t).sort((a, b) => a.debut.localeCompare(b.debut));
  const passes = rdvs.filter((r) => !prochains.includes(r));
  return { prochains, passes };
}

function Entete({
  patient,
  disposition,
  peutEditer,
  maintenant,
  lienRetour,
  libelleRetour,
}: {
  patient: Patient;
  disposition: "ecran" | "panneau";
  peutEditer: boolean;
  maintenant: Date;
  lienRetour: string;
  libelleRetour: string;
}) {
  const ecran = disposition === "ecran";
  const nom = nomPatient(patient);
  const Titre = ecran ? "h1" : "h2";
  // Après la prise de RDV, retour à cette fiche.
  const nouveauRdv = lienPriseRdv({ patient: patient.id, retour: lienPatients({ patient: patient.id }) });
  // Panneau (320 px) : libellés seuls, pour que « Nouveau RDV » tienne sur une ligne.
  const modifier = (
    <Link href={lienModifierPatient(patient.id)} className={buttonClasses({ variant: "secondaire", size: "sm", fullWidth: !ecran, className: "shrink-0 whitespace-nowrap" })}>
      {ecran && <Icon name="edit" size={18} />}
      Modifier
    </Link>
  );

  return (
    <header className={cn("bg-structure text-sur-structure", ecran ? "rounded-b-entete px-5 pb-6 pt-3" : "px-6 pb-6 pt-5")}>
      <div className="flex items-center justify-between gap-3">
        {ecran ? (
          <Link href={lienRetour} className="-ml-1 inline-flex h-11 items-center gap-1 font-bold">
            <Icon name="chevronLeft" size={18} strokeWidth={2.2} />
            {libelleRetour}
          </Link>
        ) : (
          <span className="text-detail font-bold uppercase tracking-wider text-structure-texte-2">Fiche patient</span>
        )}
        {ecran ? (
          peutEditer && modifier
        ) : (
          <Link
            href={lienRetour}
            scroll={false}
            aria-label="Fermer la fiche"
            className="-mr-2 flex size-11 items-center justify-center rounded-xl text-structure-texte-2 hover:bg-voile hover:text-sur-structure"
          >
            <Icon name="close" size={18} strokeWidth={2.2} />
          </Link>
        )}
      </div>

      <div className="mt-3 flex items-start gap-3.5">
        <Avatar nom={nom} size="lg" />
        <div className="min-w-0 flex-1">
          <Titre id={`titre-fiche-${disposition}`} className="text-balance break-words font-titre text-titre-ecran font-extrabold">
            {nom}
          </Titre>
          <p className="mt-1 text-corps text-structure-texte-2">
            {patient.sexe} · {formatAge(patient.dateNaissance, maintenant)} · {patient.sexe === "Femme" ? "née" : "né"} le{" "}
            {formatDateSimple(patient.dateNaissance)}
          </p>
        </div>
      </div>

      {ecran ? (
        <div className={cn("mt-4 grid gap-2", peutEditer && "grid-cols-2")}>
          <a href={`tel:${patient.telephone}`} className={buttonClasses({ variant: "secondaire", fullWidth: true })}>
            <Icon name="phone" size={18} />
            Appeler
          </a>
          {peutEditer && (
            <Link href={nouveauRdv} className={buttonClasses({ variant: "principal", fullWidth: true })}>
              <Icon name="plus" size={18} strokeWidth={2.4} />
              Nouveau RDV
            </Link>
          )}
        </div>
      ) : (
        peutEditer && (
          <div className="mt-4 grid grid-cols-2 gap-2">
            {modifier}
            <Link href={nouveauRdv} className={buttonClasses({ variant: "principal", size: "sm", fullWidth: true, className: "whitespace-nowrap" })}>
              Nouveau RDV
            </Link>
          </div>
        )
      )}
    </header>
  );
}

function Informations({ patient, carte }: { patient: Patient; carte: boolean }) {
  return (
    <dl className={cn("grid grid-cols-[96px_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-corps", carte && "rounded-carte bg-surface p-4 shadow-[inset_0_0_0_1px_var(--filet)]")}>
      <dt className="text-texte-2">Téléphone</dt>
      <dd>
        <a href={`tel:${patient.telephone}`} className="whitespace-nowrap font-semibold text-action underline underline-offset-2">
          {formatInternational(patient.telephone)}
        </a>
      </dd>
      <dt className="text-texte-2">Adresse</dt>
      <dd className="break-words">{patient.adresse || <span className="text-texte-2">Non renseignée</span>}</dd>
      <dt className="text-texte-2">Dossier</dt>
      <dd>
        n° {patient.numeroDossier} · créé le {formatDateSimple(patient.creeLe)}
        {patient.creePar && ` par ${patient.creePar}`}
      </dd>
    </dl>
  );
}

function Rendezvous({ historique, maintenant, ecran }: { historique: UseQueryResult<HistoriquePatient>; maintenant: Date; ecran: boolean }) {
  // Sous le titre de la fiche : h2 en plein écran (le nom est le h1), h3 dans le panneau (le nom est un h2).
  const Titre = ecran ? "h2" : "h3";
  if (historique.isError && !historique.data) {
    return (
      <Notice ton="erreur" titre="Rendez-vous indisponibles.">
        <p>{messageErreur(historique.error)}</p>
        <Button variant="secondaire" size="sm" className="mt-2" loading={historique.isFetching} loadingLabel="Nouvel essai…" onClick={() => void historique.refetch()}>
          Réessayer
        </Button>
      </Notice>
    );
  }
  if (!historique.data) {
    return (
      <div aria-busy="true" className="flex flex-col gap-2.5">
        <span className="sr-only">Chargement des rendez-vous…</span>
        <Skeleton className="h-20 rounded-carte" />
        <Skeleton className="h-4 w-3/5" />
        <Skeleton className="h-4 w-4/5" />
      </div>
    );
  }

  const { prochains, passes } = repartir(historique.data.rendezVous, maintenant);
  const tronque = historique.data.rendezVous.length >= TAILLE_HISTORIQUE;
  return (
    <>
      <section aria-labelledby={`titre-prochains-${ecran ? "ecran" : "panneau"}`} className="flex flex-col gap-2">
        <Titre id={`titre-prochains-${ecran ? "ecran" : "panneau"}`} className="font-titre text-titre-carte font-bold">
          {prochains.length > 1 ? "Prochains rendez-vous" : "Prochain rendez-vous"}
        </Titre>
        {prochains.length === 0 ? (
          <p className="text-corps text-texte-2">Aucun rendez-vous à venir.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {prochains.map((r) => (
              <li key={r.id}>
                <Link href={lienRdv(r)} className="flex items-start justify-between gap-3 rounded-carte bg-accent-pale p-4 text-encre transition-opacity hover:opacity-90">
                  <span className="min-w-0">
                    <span className="block font-bold">
                      {formatDateTitre(r.debut)} · {formatHeure(r.debut)}
                    </span>
                    <span className="block text-detail text-texte-3">
                      {nomMedecin(r.medecin)} · {r.motif}
                    </span>
                  </span>
                  <StatusBadge statut={r.statut} className="shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby={`titre-historique-${ecran ? "ecran" : "panneau"}`} className="flex flex-col gap-1">
        <Titre id={`titre-historique-${ecran ? "ecran" : "panneau"}`} className="font-titre text-titre-carte font-bold">
          Historique · {formatCompte(passes.length, "rendez-vous", "rendez-vous")}
        </Titre>
        {passes.length === 0 ? (
          <p className="text-corps text-texte-2">Aucun rendez-vous passé.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-filet">
            {passes.map((r) => (
              <li key={r.id}>
                <Link href={lienRdv(r)} className="flex min-h-14 items-center justify-between gap-3 py-2 text-encre hover:bg-lin/50">
                  <span className="min-w-0">
                    <span className="block font-semibold">{formatDateTitre(r.debut)}</span>
                    <span className="block truncate text-detail text-texte-2">
                      {nomMedecin(r.medecin)} · {r.motif}
                    </span>
                  </span>
                  <StatusBadge statut={r.statut} className="shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {tronque && <p className="pt-1 text-detail text-texte-2">Les {TAILLE_HISTORIQUE} rendez-vous les plus récents.</p>}
      </section>
    </>
  );
}

/** Erreur de chargement de la fiche : 403 (patient d'un confrère), 404, ou autre (réessayer). */
export function ErreurFiche({ erreur, enCours, onReessayer, lienRetour, libelleRetour }: { erreur: unknown; enCours: boolean; onReessayer: () => void; lienRetour: string; libelleRetour: string }) {
  const status = erreur instanceof ApiError ? erreur.status : 0;
  const retour = (
    <Link href={lienRetour} scroll={false} className={buttonClasses({ variant: "secondaire" })}>
      {libelleRetour}
    </Link>
  );
  if (status === 403) {
    return (
      <ErrorState
        title="Ce dossier n’est pas accessible"
        description={(erreur as ApiError).problem.detail ?? messageErreur(erreur)}
        code="ERR-PAT-403"
        icon="lock"
        action={retour}
      />
    );
  }
  if (status === 404) {
    return <ErrorState title="Patient introuvable" description="Ce dossier n’existe pas ou n’est plus disponible." code="ERR-PAT-404" icon="users" action={retour} />;
  }
  return <ErreurChargement titre="Impossible de charger la fiche" prefixe="PAT" erreur={erreur} enCours={enCours} onReessayer={onReessayer} />;
}

export function FichePatient({
  fiche,
  historique,
  disposition,
  peutEditer,
  maintenant,
  lienRetour,
  libelleRetour,
}: {
  fiche: UseQueryResult<Patient>;
  historique: UseQueryResult<HistoriquePatient>;
  disposition: "ecran" | "panneau";
  peutEditer: boolean;
  maintenant: Date;
  lienRetour: string;
  /** Texte du lien de retour (mobile) et du bouton de l'état d'erreur. */
  libelleRetour: string;
}) {
  const ecran = disposition === "ecran";
  const cadre = ecran ? "" : "overflow-hidden rounded-panneau bg-surface shadow-[inset_0_0_0_1px_var(--filet)]";

  if (fiche.isError && !fiche.data) {
    return (
      <div className={cn(cadre, ecran ? "px-4 pt-6" : "p-[22px]")}>
        <ErreurFiche erreur={fiche.error} enCours={fiche.isFetching} onReessayer={() => void fiche.refetch()} lienRetour={lienRetour} libelleRetour={libelleRetour} />
      </div>
    );
  }
  if (!fiche.data) {
    return (
      <div className={cn(cadre, ecran ? "px-5 pt-6" : "p-[22px]")}>
        <SkeletonList rows={5} label="Chargement de la fiche…" />
      </div>
    );
  }

  const patient = fiche.data;
  return (
    <article aria-labelledby={`titre-fiche-${disposition}`} className={cn(cadre, "flex flex-col")}>
      <Entete patient={patient} disposition={disposition} peutEditer={peutEditer} maintenant={maintenant} lienRetour={lienRetour} libelleRetour={libelleRetour} />
      <div className={cn("flex flex-col gap-5", ecran ? "px-4 pb-8 pt-5" : "px-6 pb-6 pt-5")}>
        <Informations patient={patient} carte={ecran} />
        <Rendezvous historique={historique} maintenant={maintenant} ecran={ecran} />
      </div>
    </article>
  );
}

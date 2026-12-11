"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/States";
import { SlotConflict } from "@/components/rdv/SlotPicker";
import { ApiError, messageErreur } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDateTitre, formatHeure, formatPlage, nomMedecin, nomPatient } from "@/lib/format";
import { formatInternational } from "@/lib/phone";
import type { Creneau, MedecinResume, PatientResume } from "@/lib/types";
import { PANNEAU } from "../../_accueil/communs";

/*
 * Récapitulatif de la prise de RDV : panneau à droite sur ordinateur (R-Bureau), étape « Confirmation »
 * (R-Mobile 05), et réponses refusées par le serveur (R-Mobile 06 : créneau pris ; patient déjà attendu ; autre).
 */

const LIBELLE = "text-detail font-bold uppercase tracking-wider text-texte-2";

/** Échec de l'enregistrement, tel que l'assistant l'affiche. La saisie est toujours conservée. */
export type Echec =
  | { type: "pris"; demande: string; proposes: Creneau[] }
  | { type: "patient"; message: string }
  | { type: "creneau"; message: string }
  | { type: "version"; message: string }
  | { type: "autre"; message: string };

/** Traduit une erreur d'enregistrement ; `null` pour une session expirée (retour à la connexion en cours). */
export function echecDe(erreur: unknown, debut: string): Echec | null {
  if (erreur instanceof ApiError) {
    if (erreur.sessionExpiree) return null;
    if (erreur.creneauPris) return { type: "pris", demande: debut, proposes: erreur.problem.creneauxProposes ?? [] };
    if (erreur.patientIndisponible) return { type: "patient", message: messageErreur(erreur) };
    if (erreur.creneauInvalide) return { type: "creneau", message: messageErreur(erreur) };
    if (erreur.versionPerimee || erreur.status === 409) return { type: "version", message: messageErreur(erreur) };
  }
  return { type: "autre", message: messageErreur(erreur) };
}

/** Date et plage du créneau (« Mardi 8 décembre 2026 », « 10h00 – 10h30 »). */
function DateCreneau({ debut, fin, barre = false }: { debut: string; fin: string | null; barre?: boolean }) {
  const Balise = barre ? "del" : "p";
  return (
    <Balise className={cn("block", barre && "text-texte-2")}>
      <span className="block font-bold">{formatDateTitre(debut)}</span>
      {fin && <span className={cn("block font-titre font-extrabold", barre ? "text-titre-section" : "text-chiffre")}>{formatPlage(debut, fin)}</span>}
    </Balise>
  );
}

/** Ligne « libellé / valeur » du panneau. */
function Ligne({ libelle, children, action }: { libelle: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start gap-3 border-t border-filet pt-3">
      <div className="min-w-0 flex-1">
        <p className={LIBELLE}>{libelle}</p>
        <div className="mt-0.5 text-corps">{children}</div>
      </div>
      {action}
    </div>
  );
}

function ValeurPatient({ patient }: { patient: PatientResume }) {
  return (
    <>
      <span className="block break-words font-bold leading-tight">{nomPatient(patient)}</span>
      <span className="block whitespace-nowrap text-detail text-texte-2">{formatInternational(patient.telephone)}</span>
    </>
  );
}

function ValeurMedecin({ medecin }: { medecin: MedecinResume }) {
  return (
    <>
      <span className="block font-bold">{nomMedecin(medecin)}</span>
      <span className="block text-detail text-texte-2">{medecin.specialite}</span>
    </>
  );
}

const A_VENIR = <span className="text-texte-2">À l’étape suivante</span>;

/** Panneau « Récapitulatif » à droite de l'assistant, sur ordinateur. */
export function RecapitulatifLateral({
  patient,
  medecin,
  debut,
  fin,
  motif,
  avant,
}: {
  patient: PatientResume | null;
  medecin: MedecinResume | null;
  debut: string | null;
  fin: string | null;
  motif: string | null;
  /** Reprogrammation : créneau actuel du RDV. */
  avant?: { debut: string; fin: string };
}) {
  return (
    <aside aria-labelledby="titre-recapitulatif" className={cn(PANNEAU, "flex flex-col gap-3")}>
      <h2 id="titre-recapitulatif" className="font-titre text-titre-section font-bold">
        Récapitulatif
      </h2>
      {avant && (
        <div>
          <p className={LIBELLE}>Créneau actuel</p>
          <DateCreneau debut={avant.debut} fin={avant.fin} barre />
        </div>
      )}
      <div className="rounded-carte bg-accent-pale p-4 text-encre">
        <p className={LIBELLE}>{avant ? "Nouveau créneau" : "Créneau choisi"}</p>
        {debut ? <DateCreneau debut={debut} fin={fin} /> : <p className="mt-0.5 text-texte-3">À choisir</p>}
      </div>
      <Ligne libelle="Patient">{patient ? <ValeurPatient patient={patient} /> : A_VENIR}</Ligne>
      <Ligne libelle="Médecin">{medecin ? <ValeurMedecin medecin={medecin} /> : A_VENIR}</Ligne>
      <Ligne libelle="Motif">{motif ? <span className="break-words">{motif}</span> : A_VENIR}</Ligne>
      <p className="border-t border-filet pt-3 text-detail text-texte-2">
        Le créneau est revérifié à la confirmation. S’il a été pris entre-temps, les créneaux les plus proches vous sont proposés.
      </p>
    </aside>
  );
}

/** Étape « Confirmation » : blocs Rendez-vous, Patient, Médecin, Motif, chacun avec « Modifier » s'il est modifiable. */
export function RecapitulatifConfirmation({
  patient,
  medecin,
  debut,
  fin,
  motif,
  precisions,
  rappelSms,
  avant,
  onModifier,
}: {
  patient: PatientResume;
  medecin: MedecinResume;
  debut: string;
  fin: string | null;
  motif: string;
  precisions: string | null;
  rappelSms: boolean;
  avant?: { debut: string; fin: string };
  onModifier: (bloc: "patient" | "medecin" | "creneau" | "motif") => void;
}) {
  const modifier = (bloc: "patient" | "medecin" | "creneau" | "motif", quoi: string) => (
    <Button variant="fantome" size="sm" className="shrink-0 text-action" aria-label={`Modifier ${quoi}`} onClick={() => onModifier(bloc)}>
      Modifier
    </Button>
  );
  return (
    <div className="flex flex-col gap-3">
      {/* La plage horaire (`text-chiffre`) passe sous la ligne de « Modifier », sur toute la largeur : à 375 px, elle ne tient
          pas à côté du bouton. */}
      <div className="rounded-carte bg-accent-pale p-4 text-encre">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            {avant && (
              <>
                <p className={LIBELLE}>Avant</p>
                <DateCreneau debut={avant.debut} fin={avant.fin} barre />
                <p className={cn(LIBELLE, "mt-3")}>Après</p>
              </>
            )}
            {!avant && <p className={LIBELLE}>Rendez-vous</p>}
            <p className="font-bold">{formatDateTitre(debut)}</p>
          </div>
          {modifier("creneau", "le créneau")}
        </div>
        {fin && <p className="font-titre text-chiffre font-extrabold">{formatPlage(debut, fin)}</p>}
      </div>
      <Ligne libelle="Patient" action={avant ? undefined : modifier("patient", "le patient")}>
        <ValeurPatient patient={patient} />
      </Ligne>
      <Ligne libelle="Médecin" action={avant ? undefined : modifier("medecin", "le médecin")}>
        <ValeurMedecin medecin={medecin} />
      </Ligne>
      <Ligne libelle="Motif" action={avant ? undefined : modifier("motif", "le motif")}>
        <span className="block break-words font-bold">{motif}</span>
        {precisions && <span className="block break-words text-detail text-texte-2">{precisions}</span>}
      </Ligne>
      <Ligne libelle="Rappel par SMS">{rappelSms ? "Demandé (la veille)" : "Non demandé"}</Ligne>
    </div>
  );
}

/** Échec de l'enregistrement : créneau pris (propositions), patient déjà attendu, autre erreur. Saisie conservée. */
export function BlocEchec({
  echec,
  medecin,
  onChoisir,
  onAutreCreneau,
}: {
  echec: Echec;
  medecin: MedecinResume;
  onChoisir: (debut: string) => void;
  onAutreCreneau: () => void;
}) {
  const autreCreneau = (
    <Button variant="secondaire" size="sm" onClick={onAutreCreneau}>
      Voir tout l’agenda du médecin
    </Button>
  );
  if (echec.type === "pris") {
    return (
      <div className="flex flex-col gap-3">
        <SlotConflict demande={`${formatDateTitre(echec.demande)} à ${formatHeure(echec.demande)}`} proposes={echec.proposes} onChoisir={onChoisir} />
        {echec.proposes.length === 0 && <p className="text-corps text-texte-2">Aucun autre créneau libre avec {nomMedecin(medecin)} dans les 90 prochains jours.</p>}
        <div>{autreCreneau}</div>
      </div>
    );
  }
  if (echec.type === "patient") {
    return (
      <Notice ton="erreur" titre="Ce patient est déjà attendu à cette heure">
        <p>{echec.message} Votre saisie est conservée.</p>
        <div className="mt-2">
          <Button variant="secondaire" size="sm" onClick={onAutreCreneau}>
            Choisir un autre créneau
          </Button>
        </div>
      </Notice>
    );
  }
  return (
    <Notice ton="erreur" titre="Le rendez-vous n’a pas été enregistré">
      {echec.message} Votre saisie est conservée.
    </Notice>
  );
}

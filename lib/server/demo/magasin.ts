import "server-only";
import { AUDIT_DEMO, AUDIT_DEMO_HISTORIQUE, MEDECINS, PATIENTS, RDV_DEMO } from "@/lib/demo";
import { jourIso } from "@/lib/horloge";
import type { AuditEntry, CreerRendezVous, DonneesMedecin, DonneesPatient, Medecin, MedecinResume, MotifAnnulation, Patient, PatientResume, RendezVous, StatutRdv } from "@/lib/types";

/*
 * Magasin de démonstration en mémoire, côté serveur uniquement.
 * Sert les routes BFF /api/... quand AUTH_MODE=demo ; disparaît au branchement de l'API .NET.
 *
 * - Initialisé à partir de lib/demo.ts (copie profonde : les données sources restent intactes).
 * - Rangé sur globalThis : il survit au rechargement à chaud en développement.
 * - Propre au processus et remis à zéro au redémarrage du serveur.
 * - Modifiable (actions des écrans à venir) : contrôle du jeton de concurrence `version`,
 *   comme le fera l'API (409), et inscription au journal d'audit.
 */

/**
 * Dernier changement de statut d'un RDV, gardé pour la restauration (« Annuler » du toast).
 * Interne au magasin : jamais renvoyé au navigateur.
 */
export type ChangementStatut = {
  auteurId: string;
  /** Instant réel du serveur (Date.now()), indépendant de l'horloge figée de la démo. */
  faitLe: number;
  /** Version du RDV juste après le changement. */
  versionApres: string;
  avant: { statut: StatutRdv; motifAnnulation: MotifAnnulation | null; commentaireAnnulation: string | null };
};

type EtatMagasin = {
  medecins: Medecin[];
  patients: Patient[];
  rendezVous: RendezVous[];
  audit: AuditEntry[];
  changementsStatut: Map<string, ChangementStatut>;
};

const CLE = Symbol.for("clinirdv.magasin-demo");
type AvecMagasin = typeof globalThis & { [CLE]?: EtatMagasin };

function etat(): EtatMagasin {
  const g = globalThis as AvecMagasin;
  g[CLE] ??= {
    ...structuredClone({ medecins: MEDECINS, patients: PATIENTS, rendezVous: RDV_DEMO, audit: [...AUDIT_DEMO, ...AUDIT_DEMO_HISTORIQUE] }),
    changementsStatut: new Map(),
  };
  return g[CLE];
}

/* ------------------------------------------------------------------ */
/* Lectures (copies : un appelant ne modifie jamais le magasin)        */
/* ------------------------------------------------------------------ */

export function lireMedecins(): Medecin[] {
  return structuredClone(etat().medecins);
}

export function lirePatients(): Patient[] {
  return structuredClone(etat().patients);
}

/** RDV dont le début tombe entre `du` et `au` inclus (jours ISO, fuseau d'Abidjan), triés par début. */
export function lireRendezVous({ du, au, medecinId }: { du: string; au: string; medecinId?: string | null }): RendezVous[] {
  const liste = etat().rendezVous.filter((r) => {
    const jour = jourIso(new Date(r.debut));
    return jour >= du && jour <= au && (!medecinId || r.medecin.id === medecinId);
  });
  return structuredClone(liste).sort((a, b) => a.debut.localeCompare(b.debut) || a.id.localeCompare(b.id));
}

/** Un patient par son identifiant, ou `null`. */
export function lirePatientParId(id: string): Patient | null {
  const patient = etat().patients.find((p) => p.id === id);
  return patient ? structuredClone(patient) : null;
}

/** RDV d'un patient (d'un seul médecin si `medecinId`), du plus récent au plus ancien. */
export function lireRendezVousDuPatient(patientId: string, medecinId?: string | null): RendezVous[] {
  const liste = etat().rendezVous.filter((r) => r.patient.id === patientId && (!medecinId || r.medecin.id === medecinId));
  return structuredClone(liste).sort((a, b) => b.debut.localeCompare(a.debut) || b.id.localeCompare(a.id));
}

/** Tous les RDV (d'un seul médecin si `medecinId`), dans l'ordre du magasin : repères de la liste des patients. */
export function lireTousRendezVous(medecinId?: string | null): RendezVous[] {
  return structuredClone(etat().rendezVous.filter((r) => !medecinId || r.medecin.id === medecinId));
}

/** Un autre RDV non annulé du même médecin commence-t-il au même instant ? (restauration d'une annulation) */
export function creneauOccupe(medecinId: string, debut: string, saufId: string): boolean {
  return etat().rendezVous.some((r) => r.id !== saufId && r.medecin.id === medecinId && r.debut === debut && r.statut !== "Annule");
}

/** Un RDV par son identifiant, ou `null`. */
export function lireRendezVousParId(id: string): RendezVous | null {
  const rdv = etat().rendezVous.find((r) => r.id === id);
  return rdv ? structuredClone(rdv) : null;
}

/**
 * Journal, du plus récent au plus ancien. À date égale (horloge figée de la démo), la dernière
 * entrée ajoutée passe devant : la liste est inversée avant un tri stable.
 */
export function lireAudit(): AuditEntry[] {
  return structuredClone(etat().audit)
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date));
}

/* ------------------------------------------------------------------ */
/* Modifications                                                       */
/* ------------------------------------------------------------------ */

export type ResultatModification = { ok: true; rdv: RendezVous } | { ok: false; raison: "introuvable" | "version" };

/**
 * Modifie un RDV si `version` correspond encore à la version stockée (sinon `version` → 409),
 * puis lui attribue une nouvelle version.
 */
export function modifierRendezVous(
  id: string,
  version: string,
  patch: Partial<Omit<RendezVous, "id" | "version" | "patient" | "medecin">>,
): ResultatModification {
  const liste = etat().rendezVous;
  const index = liste.findIndex((r) => r.id === id);
  if (index === -1) return { ok: false, raison: "introuvable" };
  if (liste[index].version !== version) return { ok: false, raison: "version" };
  liste[index] = { ...liste[index], ...patch, version: nouvelleVersion() };
  return { ok: true, rdv: structuredClone(liste[index]) };
}

/**
 * Crée un RDV planifié (identifiant `r-c<n>`, version initiale) et le renvoie. Les contrôles (validation, créneau,
 * occupation, droits) sont faits avant, par la route ; `fin` est calculée par elle (`finCreneau`).
 */
export function creerRendezVous(
  demande: Omit<CreerRendezVous, "patientId" | "medecinId">,
  { patient, medecin, fin, auteur, maintenant }: { patient: PatientResume; medecin: MedecinResume; fin: string; auteur: string; maintenant: Date },
): RendezVous {
  const liste = etat().rendezVous;
  const rdv: RendezVous = {
    id: `r-c${liste.length + 1}`,
    patient: { id: patient.id, nom: patient.nom, prenoms: patient.prenoms, telephone: patient.telephone, sexe: patient.sexe, dateNaissance: patient.dateNaissance },
    medecin: { id: medecin.id, nom: medecin.nom, prenoms: medecin.prenoms, specialite: medecin.specialite },
    debut: demande.debut,
    fin,
    motif: demande.motif,
    precisions: demande.precisions ?? null,
    statut: "Planifie",
    rappelSms: demande.rappelSms,
    creePar: auteur,
    creeLe: maintenant.toISOString(),
    arriveLe: null,
    version: nouvelleVersion(),
  };
  liste.push(rdv);
  return structuredClone(rdv);
}

/**
 * Crée un dossier patient : identifiant et numéro de dossier suivants (p-713 → « P-00713 »), version initiale.
 * Les contrôles (validation, doublons, droits) sont faits avant, par la route.
 */
export function creerPatient(donnees: DonneesPatient, auteur: string, maintenant: Date): Patient {
  const liste = etat().patients;
  const suivant = Math.max(0, ...liste.map((p) => Number(p.id.replace(/^p-/, "")) || 0)) + 1;
  const patient: Patient = {
    id: `p-${suivant}`,
    numeroDossier: `P-${String(suivant).padStart(5, "0")}`,
    ...donnees,
    creeLe: maintenant.toISOString(),
    creePar: auteur,
    version: nouvelleVersion(),
  };
  liste.push(patient);
  return structuredClone(patient);
}

export type ResultatModificationPatient = { ok: true; patient: Patient } | { ok: false; raison: "introuvable" | "version" };

/**
 * Modifie un dossier patient si `version` correspond encore (sinon `version` → 409), lui attribue une nouvelle version
 * et met à jour le résumé du patient porté par ses RDV (nom, téléphone… affichés dans l'agenda).
 */
export function modifierPatient(id: string, version: string, donnees: DonneesPatient): ResultatModificationPatient {
  const { patients, rendezVous } = etat();
  const index = patients.findIndex((p) => p.id === id);
  if (index === -1) return { ok: false, raison: "introuvable" };
  if (patients[index].version !== version) return { ok: false, raison: "version" };
  patients[index] = { ...patients[index], ...donnees, version: nouvelleVersion() };
  const { nom, prenoms, telephone, sexe, dateNaissance } = patients[index];
  for (const r of rendezVous) {
    if (r.patient.id === id) r.patient = { id, nom, prenoms, telephone, sexe, dateNaissance };
  }
  return { ok: true, patient: structuredClone(patients[index]) };
}

/** Une fiche médecin par son identifiant, ou `null`. */
export function lireMedecinParId(id: string): Medecin | null {
  const medecin = etat().medecins.find((m) => m.id === id);
  return medecin ? structuredClone(medecin) : null;
}

/** Nouvelle fiche médecin (`m-<n>`), sans compte rattaché. */
export function creerMedecin(donnees: DonneesMedecin): Medecin {
  const { medecins } = etat();
  const numero = medecins.reduce((max, m) => Math.max(max, Number(/^m-(\d+)$/.exec(m.id)?.[1] ?? 0)), 100) + 1;
  const medecin: Medecin = { id: `m-${numero}`, ...structuredClone(donnees), utilisateurId: null, version: nouvelleVersion() };
  medecins.push(medecin);
  return structuredClone(medecin);
}

export type ResultatModificationMedecin = { ok: true; medecin: Medecin } | { ok: false; raison: "introuvable" | "version" };

/**
 * Modifie une fiche si la version correspond, et recopie son résumé (nom, prénoms, spécialité) dans ses RDV.
 * Les RDV ne sont jamais annulés ni déplacés ici.
 */
export function modifierMedecin(id: string, version: string, donnees: DonneesMedecin): ResultatModificationMedecin {
  const { medecins, rendezVous } = etat();
  const index = medecins.findIndex((m) => m.id === id);
  if (index === -1) return { ok: false, raison: "introuvable" };
  if (medecins[index].version !== version) return { ok: false, raison: "version" };
  medecins[index] = { ...medecins[index], ...structuredClone(donnees), version: nouvelleVersion() };
  const { nom, prenoms, specialite } = medecins[index];
  for (const r of rendezVous) {
    if (r.medecin.id === id) r.medecin = { id, nom, prenoms, specialite };
  }
  return { ok: true, medecin: structuredClone(medecins[index]) };
}

/**
 * Rattache la fiche `medecinId` au compte `compteId` (et détache toute autre fiche de ce compte), ou détache
 * le compte de toute fiche si `medecinId` vaut `null`. Change la version des fiches touchées.
 */
export function rattacherFiche(compteId: string, medecinId: string | null): void {
  for (const m of etat().medecins) {
    const doitEtreRattachee = m.id === medecinId;
    const estRattachee = m.utilisateurId === compteId;
    if (doitEtreRattachee && !estRattachee) Object.assign(m, { utilisateurId: compteId, version: nouvelleVersion() });
    else if (!doitEtreRattachee && estRattachee) Object.assign(m, { utilisateurId: null, version: nouvelleVersion() });
  }
}

/** Inscrit une entrée au journal (ajout seul) et renvoie l'entrée complète. */
export function ajouterAudit(entree: Omit<AuditEntry, "id" | "reference">): AuditEntry {
  const journal = etat().audit;
  const numero = journal.length + 1;
  const complete: AuditEntry = {
    ...structuredClone(entree),
    id: `a-d${numero}`,
    reference: `AUD-${entree.date.slice(0, 10).replaceAll("-", "")}-D${String(numero).padStart(3, "0")}`,
  };
  journal.push(complete);
  return structuredClone(complete);
}

/** Mémorise le dernier changement de statut d'un RDV (remplace le précédent). */
export function enregistrerChangementStatut(rdvId: string, changement: ChangementStatut): void {
  etat().changementsStatut.set(rdvId, structuredClone(changement));
}

export function lireChangementStatut(rdvId: string): ChangementStatut | null {
  const changement = etat().changementsStatut.get(rdvId);
  return changement ? structuredClone(changement) : null;
}

/** Oublie le changement mémorisé (après restauration, ou après une autre modification du RDV). */
export function oublierChangementStatut(rdvId: string): void {
  etat().changementsStatut.delete(rdvId);
}

/** Jeton de concurrence opaque, comme un rowversion encodé en base64. */
function nouvelleVersion(): string {
  const octets = crypto.getRandomValues(new Uint8Array(8));
  return btoa(String.fromCharCode(...octets));
}

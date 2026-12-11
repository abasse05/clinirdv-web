import { ROUTE_AGENDA, ROUTE_NOUVEAU_RDV } from "./agenda";
import { jourIso } from "./horloge";
import { ROUTE_ACCUEIL, cheminRetourSur } from "./navigation";
import { MOTIF_RDV_MAX, PRECISIONS_RDV_MAX, type CreerRendezVous, type RendezVous } from "./types";

/*
 * Assistant de prise de RDV (/rendez-vous/nouveau) : étapes, URL, validation de la saisie et du corps des routes.
 * Fonctions pures, testées dans lib/prise-rdv.test.ts. Règles du créneau : lib/regles-creneau.ts.
 *
 * URL : `?patient=&medecin=&debut=&etape=&retour=` (création) ou `?rdv=&debut=&etape=&retour=` (reprogrammation).
 * Une valeur absente ou invalide est ignorée ; l'étape demandée est ramenée à la première étape incomplète.
 */

export const ETAPES_RDV = ["patient", "medecin", "creneau", "motif", "confirmation"] as const;
export type EtapeRdv = (typeof ETAPES_RDV)[number];

/** Reprogrammation : patient, médecin et motif ne changent pas. */
export const ETAPES_REPROGRAMMATION = ["creneau", "confirmation"] as const satisfies readonly EtapeRdv[];

export const ETAPE_LIBELLES: Record<EtapeRdv, string> = {
  patient: "Patient",
  medecin: "Médecin",
  creneau: "Date et créneau",
  motif: "Motif",
  confirmation: "Confirmation",
};

/** Libellé du bouton « Continuer · … » vers une étape. */
export const ETAPE_SUITE: Record<EtapeRdv, string> = {
  patient: "patient",
  medecin: "médecin",
  creneau: "date et créneau",
  motif: "motif",
  confirmation: "vérifier",
};

/** Motifs proposés en un geste (maquette R-Mobile 04) ; le motif reste un texte libre. */
export const MOTIFS_SUGGERES = [
  "Consultation",
  "Suivi",
  "Renouvellement d’ordonnance",
  "Résultats d’analyses",
  "Vaccination",
  "Certificat médical",
] as const;

/** Identifiant lisible dans l'URL (même forme que celle acceptée par les routes /api). */
const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** Instant ISO UTC : « 2026-12-08T10:00:00.000Z » (secondes et millièmes facultatifs). */
const RE_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;

/** Vrai pour un instant ISO UTC qui existe au calendrier. */
export function estInstantIso(valeur: string): boolean {
  if (!RE_INSTANT.test(valeur)) return false;
  const d = new Date(valeur);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 16) === valeur.slice(0, 16);
}

export type EtatPriseRdv = {
  patient: string | null;
  medecin: string | null;
  /** Instant ISO normalisé (`toISOString`). */
  debut: string | null;
  etape: EtapeRdv | null;
  /** RDV à reprogrammer (mode reprogrammation). */
  rdv: string | null;
  /** Chemin interne de retour (validé par `cheminRetourSur`). */
  retour: string | null;
};

type Params = Record<string, string | string[] | undefined>;

/** Lit l'URL de l'assistant ; toute valeur invalide devient `null`. */
export function lirePriseRdv(params: Params): EtatPriseRdv {
  const texte = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);
  const id = (v: string | string[] | undefined) => {
    const t = texte(v);
    return t && RE_ID.test(t) ? t : null;
  };
  const debut = texte(params.debut);
  const etape = texte(params.etape);
  return {
    patient: id(params.patient),
    medecin: id(params.medecin),
    debut: debut && estInstantIso(debut) ? new Date(debut).toISOString() : null,
    etape: ETAPES_RDV.find((e) => e === etape) ?? null,
    rdv: id(params.rdv),
    retour: cheminRetourSur(texte(params.retour)),
  };
}

/** « /rendez-vous/nouveau?patient=…&medecin=…&debut=…&etape=…&retour=… » (valeurs vides omises). */
export function lienPriseRdv(etat: Partial<EtatPriseRdv>): string {
  const params = new URLSearchParams();
  for (const cle of ["rdv", "patient", "medecin", "debut", "etape", "retour"] as const) {
    const valeur = etat[cle];
    if (valeur) params.set(cle, valeur);
  }
  const qs = params.toString();
  return qs ? `${ROUTE_NOUVEAU_RDV}?${qs}` : ROUTE_NOUVEAU_RDV;
}

/** Reprogrammation d'un RDV (étape créneau, ou confirmation si `debut` est donné). */
export function lienReprogrammation(rdvId: string, { debut, retour }: { debut?: string | null; retour?: string | null } = {}): string {
  return lienPriseRdv({ rdv: rdvId, debut, etape: debut ? "confirmation" : "creneau", retour });
}

/** Saisie connue de l'assistant, pour savoir quelles étapes sont complètes. */
export type Completude = { patient: boolean; medecin: boolean; creneau: boolean; motif: boolean };

/** Première étape incomplète (confirmation si tout est rempli). */
export function premiereEtapeIncomplete(c: Completude, etapes: readonly EtapeRdv[] = ETAPES_RDV): EtapeRdv {
  return etapes.find((e) => e !== "confirmation" && !c[e]) ?? "confirmation";
}

/**
 * Étape affichée : l'étape demandée (URL), sauf si une étape précédente est incomplète (on ne saute jamais une étape
 * vide, par exemple après un rechargement : le motif n'est pas dans l'URL). Sans étape demandée : la première incomplète.
 */
export function etapeEffective(demandee: EtapeRdv | null, c: Completude, etapes: readonly EtapeRdv[] = ETAPES_RDV): EtapeRdv {
  const incomplete = premiereEtapeIncomplete(c, etapes);
  if (!demandee || !etapes.includes(demandee)) return incomplete;
  return etapes.indexOf(demandee) < etapes.indexOf(incomplete) ? demandee : incomplete;
}

/** Étape qui suit « Continuer » : la première étape incomplète après l'étape courante, sinon la confirmation. */
export function etapeSuivante(courante: EtapeRdv, c: Completude, etapes: readonly EtapeRdv[] = ETAPES_RDV): EtapeRdv {
  const apres = etapes.slice(etapes.indexOf(courante) + 1);
  return apres.find((e) => e !== "confirmation" && !c[e]) ?? "confirmation";
}

/** Étape précédente (« Retour »), ou `null` sur la première. */
export function etapePrecedente(courante: EtapeRdv, etapes: readonly EtapeRdv[] = ETAPES_RDV): EtapeRdv | null {
  const i = etapes.indexOf(courante);
  return i > 0 ? etapes[i - 1] : null;
}

/** Espaces de début et de fin retirés, espaces multiples réduits. */
function nettoyer(valeur: string): string {
  return valeur.replace(/\s+/g, " ").trim();
}

/** Motif : obligatoire, 120 caractères au plus (après nettoyage). Message d'erreur, ou `null`. */
export function erreurMotif(motif: string): string | null {
  const t = nettoyer(motif);
  if (!t) return "Indiquez le motif du rendez-vous.";
  if (t.length > MOTIF_RDV_MAX) return `Le motif ne doit pas dépasser ${MOTIF_RDV_MAX} caractères.`;
  return null;
}

/** Précisions : facultatives, 250 caractères au plus. Message d'erreur, ou `null`. */
export function erreurPrecisions(precisions: string): string | null {
  return precisions.trim().length > PRECISIONS_RDV_MAX ? `Les précisions ne doivent pas dépasser ${PRECISIONS_RDV_MAX} caractères.` : null;
}

export type ResultatLecture<T> = { ok: true; valeur: T } | { ok: false; erreurs: Record<string, string> };

const texteOuVide = (v: unknown) => (typeof v === "string" ? v : null);

/**
 * Corps de POST /api/rendez-vous : identifiants bien formés, début en instant ISO UTC, motif (120) et précisions (250)
 * nettoyés, `rappelSms` booléen (faux par défaut). Messages par champ sinon (400).
 */
export function lireDemandeRdv(corps: Record<string, unknown>): ResultatLecture<CreerRendezVous> {
  const erreurs: Record<string, string> = {};
  const { patientId, medecinId, debut, motif, precisions, rappelSms } = corps;
  if (typeof patientId !== "string" || !RE_ID.test(patientId)) erreurs.patientId = "Patient manquant ou invalide.";
  if (typeof medecinId !== "string" || !RE_ID.test(medecinId)) erreurs.medecinId = "Médecin manquant ou invalide.";
  if (typeof debut !== "string" || !estInstantIso(debut)) erreurs.debut = "Début manquant ou invalide (instant ISO 8601 en UTC).";
  const texteMotif = texteOuVide(motif);
  const eMotif = texteMotif === null ? "Indiquez le motif du rendez-vous." : erreurMotif(texteMotif);
  if (eMotif) erreurs.motif = eMotif;
  if (precisions !== undefined && precisions !== null && typeof precisions !== "string") erreurs.precisions = "Les précisions doivent être un texte.";
  const textePrecisions = texteOuVide(precisions) ?? "";
  const ePrecisions = erreurPrecisions(textePrecisions);
  if (ePrecisions) erreurs.precisions = ePrecisions;
  if (rappelSms !== undefined && typeof rappelSms !== "boolean") erreurs.rappelSms = "« rappelSms » doit valoir true ou false.";
  if (Object.keys(erreurs).length > 0) return { ok: false, erreurs };
  return {
    ok: true,
    valeur: {
      patientId: patientId as string,
      medecinId: medecinId as string,
      debut: new Date(debut as string).toISOString(),
      motif: nettoyer(texteMotif as string),
      precisions: textePrecisions.trim() || null,
      rappelSms: rappelSms === true,
    },
  };
}

/** Corps de PATCH /api/rendez-vous/{id}/creneau : `{ debut }` en instant ISO UTC. */
export function lireDemandeReprogrammation(corps: Record<string, unknown>): ResultatLecture<{ debut: string }> {
  const { debut } = corps;
  if (typeof debut !== "string" || !estInstantIso(debut)) return { ok: false, erreurs: { debut: "Début manquant ou invalide (instant ISO 8601 en UTC)." } };
  return { ok: true, valeur: { debut: new Date(debut).toISOString() } };
}

/** Page où revenir après la prise de RDV (tableau de bord par défaut). */
export function retourOuAccueil(retour: string | null): string {
  return retour ?? ROUTE_ACCUEIL;
}

/**
 * Après création ou reprogrammation : la page d'origine. Pour l'agenda, sur le jour du RDV, avec son détail ouvert
 * (le filtre médecin est retiré s'il masquerait ce RDV).
 */
export function retourApresEnregistrement(retour: string | null, rdv: Pick<RendezVous, "id" | "debut"> & { medecin: { id: string } }): string {
  const chemin = retourOuAccueil(retour);
  const url = new URL(chemin, "http://interne.invalid");
  if (url.pathname !== ROUTE_AGENDA) return chemin;
  url.searchParams.set("date", jourIso(new Date(rdv.debut)));
  url.searchParams.set("rdv", rdv.id);
  if (!url.searchParams.get("vue")) url.searchParams.set("vue", "jour");
  const medecin = url.searchParams.get("medecin");
  if (medecin && medecin !== rdv.medecin.id) url.searchParams.delete("medecin");
  return `${url.pathname}${url.search}`;
}

/**
 * Après la création d'un patient depuis l'assistant : retour à l'assistant avec ce patient (et sans `etape`, l'assistant
 * reprend à la première étape incomplète). `null` si `retour` n'est pas l'assistant.
 */
export function retourAvecPatient(retour: string | null, patientId: string): string | null {
  if (!retour) return null;
  const url = new URL(retour, "http://interne.invalid");
  if (url.pathname !== ROUTE_NOUVEAU_RDV) return null;
  url.searchParams.set("patient", patientId);
  url.searchParams.delete("etape");
  return `${url.pathname}${url.search}`;
}

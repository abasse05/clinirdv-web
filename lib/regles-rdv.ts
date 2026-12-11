import { jourIso } from "./horloge";
import type { RaisonRefus, RendezVous } from "./types";

/*
 * Règles de changement de statut d'un rendez-vous, partagées par les routes BFF (mode démo)
 * et par l'interface (boutons désactivés) : les deux appliquent exactement les mêmes règles.
 * Fonctions pures : « maintenant » (ou le jour courant) est toujours passé en paramètre.
 * Contrat côté API .NET : docs/api/regles-rendez-vous.md (§ 7 à 10, 13). Tests : lib/regles-rdv.test.ts.
 * Règles du créneau demandé (création, reprogrammation) : lib/regles-creneau.ts.
 */

/** Délai pendant lequel l'auteur d'un changement de statut peut l'annuler (« Annuler » du toast). */
export const DELAI_RESTAURATION_MS = 5 * 60_000;

/** Phrases prêtes à afficher, sans donnée patient. */
export const MESSAGES_REFUS: Record<RaisonRefus, string> = {
  "statut-non-planifie": "Ce rendez-vous n’est plus planifié : son statut ne peut plus être changé.",
  "pas-commence": "Ce rendez-vous n’a pas encore commencé.",
  "patient-arrive": "Le patient est en salle d’attente : annulez d’abord son arrivée.",
  "rdv-termine": "Ce rendez-vous est passé : il ne peut plus être annulé.",
  "aucun-changement": "Aucun changement de statut à annuler sur ce rendez-vous.",
  "restauration-autre-auteur": "Seule la personne qui a changé le statut peut annuler ce changement.",
  "restauration-expiree": "Le délai pour annuler ce changement est dépassé.",
  "creneau-repris": "Ce créneau a été repris par un autre rendez-vous : l’annulation ne peut plus être retirée.",
  "pas-aujourdhui": "L’arrivée d’un patient ne se note que le jour de son rendez-vous.",
  "deja-arrive": "Ce patient est déjà en salle d’attente.",
  "non-arrive": "L’arrivée de ce patient n’est pas enregistrée.",
  "rdv-commence": "Ce rendez-vous a déjà commencé : il ne peut plus être déplacé.",
  "medecin-inactif": "Ce médecin ne consulte pas en ce moment : choisissez un autre médecin.",
  "creneau-passe": "Ce créneau est déjà passé : choisissez-en un autre.",
  "creneau-dimanche": "La clinique est fermée le dimanche : choisissez un autre jour.",
  "creneau-trop-loin": "Un rendez-vous se prend au plus 90 jours à l’avance.",
  "creneau-hors-horaires": "Ce créneau ne fait pas partie des horaires de consultation du médecin.",
  "creneau-identique": "Le rendez-vous est déjà à cette heure : choisissez un autre créneau.",
};

type Rdv = Pick<RendezVous, "statut" | "debut" | "fin" | "arriveLe">;

const commence = (rdv: Rdv, maintenant: Date) => Date.parse(rdv.debut) <= maintenant.getTime();

/**
 * Honoré : RDV planifié, commencé — ou patient déjà en salle d'attente (la consultation peut commencer plus tôt).
 * Absent : RDV planifié, commencé, patient non arrivé.
 */
export function refusStatut(rdv: Rdv, cible: "Honore" | "Absent", maintenant: Date): RaisonRefus | null {
  if (rdv.statut !== "Planifie") return "statut-non-planifie";
  if (cible === "Honore") return commence(rdv, maintenant) || rdv.arriveLe ? null : "pas-commence";
  if (rdv.arriveLe) return "patient-arrive";
  return commence(rdv, maintenant) ? null : "pas-commence";
}

/** Annulé : RDV planifié, pas terminé, patient non arrivé (annuler d'abord son arrivée). */
export function refusAnnulation(rdv: Rdv, maintenant: Date): RaisonRefus | null {
  if (rdv.statut !== "Planifie") return "statut-non-planifie";
  if (Date.parse(rdv.fin) <= maintenant.getTime()) return "rdv-termine";
  if (rdv.arriveLe) return "patient-arrive";
  return null;
}

/**
 * Arrivée du patient (`arrivee` = vrai) ou son retrait (faux) : RDV planifié, du jour même (fuseau d'Abidjan),
 * patient pas encore arrivé (pour la noter) ou déjà arrivé (pour la retirer).
 */
export function refusArrivee(rdv: Pick<RendezVous, "statut" | "debut" | "arriveLe">, arrivee: boolean, aujourdhui: string): RaisonRefus | null {
  if (rdv.statut !== "Planifie") return "statut-non-planifie";
  if (jourIso(new Date(rdv.debut)) !== aujourdhui) return "pas-aujourdhui";
  if (arrivee && rdv.arriveLe) return "deja-arrive";
  if (!arrivee && !rdv.arriveLe) return "non-arrive";
  return null;
}

/** Dernier changement de statut mémorisé, vu par la règle de restauration. */
export type ChangementRestaurable = {
  auteurId: string;
  /** Instant réel (ms) du changement. */
  faitLe: number;
  /** Version du RDV juste après le changement. */
  versionApres: string;
};

/**
 * Restauration (« Annuler » du toast) : le dernier changement de statut existe et n'a pas été suivi d'une autre
 * modification, l'auteur est le même, `DELAI_RESTAURATION_MS` n'est pas dépassé (exactement 5 min : encore permis),
 * et, pour une annulation, le créneau n'a pas été repris (`creneauPris` : un autre RDV non annulé du même médecin
 * commence au même instant).
 */
export function refusRestauration(
  rdv: Pick<RendezVous, "statut" | "version">,
  changement: ChangementRestaurable | null,
  { auteurId, maintenantMs, creneauPris }: { auteurId: string; maintenantMs: number; creneauPris: boolean },
): RaisonRefus | null {
  if (!changement || rdv.statut === "Planifie" || changement.versionApres !== rdv.version) return "aucun-changement";
  if (changement.auteurId !== auteurId) return "restauration-autre-auteur";
  if (maintenantMs - changement.faitLe > DELAI_RESTAURATION_MS) return "restauration-expiree";
  if (rdv.statut === "Annule" && creneauPris) return "creneau-repris";
  return null;
}

/**
 * Reprogrammation (déplacement du même RDV, même médecin) : RDV planifié, pas encore commencé (un début égal à
 * maintenant compte comme commencé), patient pas en salle d'attente. Les contrôles du nouveau créneau sont ceux
 * de la création (lib/regles-creneau.ts).
 */
export function refusReprogrammation(rdv: Rdv, maintenant: Date): RaisonRefus | null {
  if (rdv.statut !== "Planifie") return "statut-non-planifie";
  if (commence(rdv, maintenant)) return "rdv-commence";
  if (rdv.arriveLe) return "patient-arrive";
  return null;
}

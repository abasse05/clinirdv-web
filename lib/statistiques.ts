import { debutSemaine, numeroSemaine } from "./horloge";
import type { Periode } from "./periodes";
import type { StatistiquesActivite } from "./types";

/*
 * Indicateurs dérivés de GET /api/statistiques/activite, calculés côté front (module pur, sans horloge :
 * « aujourd'hui » est passé en paramètre). Définitions : docs/api/regles-statistiques.md.
 */

/** Objectif de la clinique : un taux d'annulation sous 10 %. Constante de configuration, jamais écrite dans un écran. */
export const OBJECTIF_TAUX_ANNULATION = 0.1;

/**
 * Taux d'annulation = annulés / total, tous statuts au dénominateur (absents et à venir compris).
 * `null` si la période n'a aucun RDV.
 */
export function tauxAnnulation(s: Pick<StatistiquesActivite, "total" | "parStatut">): number | null {
  return s.total > 0 ? s.parStatut.Annule / s.total : null;
}

/** L'objectif est dépassé dès que le taux atteint `OBJECTIF_TAUX_ANNULATION`. */
export function objectifDepasse(taux: number | null): boolean {
  return taux !== null && taux >= OBJECTIF_TAUX_ANNULATION;
}

export type Evolution =
  /** `valeur` : variation relative, ex. 0.1311 pour +13 % (arrondi à l'affichage, `formatVariation`). */
  | { etat: "variation"; valeur: number }
  /** La période de comparaison n'a aucun RDV : pas de pourcentage. */
  | { etat: "aucun-precedent" }
  /** Mois pas encore terminé : un mois partiel comparé à un mois complet serait trompeur. */
  | { etat: "mois-en-cours" }
  /** Mois qui n'a pas commencé. */
  | { etat: "mois-a-venir" };

/**
 * Évolution par rapport à la période de comparaison (`periodePrecedente`, choisie par l'API).
 * - Mois : seulement si le mois consulté est entièrement passé (`au` < aujourd'hui) ;
 * - Jour et Semaine : toujours, période en cours comprise (maquette AD-Bureau).
 */
export function evolution(
  s: Pick<StatistiquesActivite, "du" | "au" | "total" | "periodePrecedente">,
  periode: Periode,
  aujourdhui: string,
): Evolution {
  if (periode === "mois") {
    if (s.du > aujourdhui) return { etat: "mois-a-venir" };
    if (s.au >= aujourdhui) return { etat: "mois-en-cours" };
  }
  if (s.periodePrecedente.total === 0) return { etat: "aucun-precedent" };
  return { etat: "variation", valeur: s.total / s.periodePrecedente.total - 1 };
}

/**
 * Vue Mois : `parJour` regroupé par semaine ISO, coupée aux bornes du mois.
 * `du` et `au` : premier et dernier jour ouvré de la semaine dans la période.
 */
export function regrouperParSemaine(
  parJour: StatistiquesActivite["parJour"],
): { numero: number; lundi: string; du: string; au: string; total: number }[] {
  const semaines: { numero: number; lundi: string; du: string; au: string; total: number }[] = [];
  for (const { jour, total } of parJour) {
    const lundi = debutSemaine(jour);
    const derniere = semaines.at(-1);
    if (derniere?.lundi === lundi) {
      derniere.au = jour;
      derniere.total += total;
    } else {
      semaines.push({ numero: numeroSemaine(jour), lundi, du: jour, au: jour, total });
    }
  }
  return semaines;
}

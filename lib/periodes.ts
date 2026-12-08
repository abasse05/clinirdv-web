import { ajouterJours, debutMois, jourDeSemaine, plageMois, plageSemaine } from "./horloge";

/*
 * Périodes de la vue d'ensemble Admin (Jour, Semaine, Mois), partagées par la route
 * GET /api/statistiques/activite et par l'écran. Module pur : ni horloge, ni réseau.
 * Règles : docs/api/regles-statistiques.md.
 */

export const PERIODES = ["jour", "semaine", "mois"] as const;
export type Periode = (typeof PERIODES)[number];

/** Période affichée sans `?periode=` dans l'URL. */
export const PERIODE_DEFAUT: Periode = "semaine";

export const PERIODE_LIBELLES: Record<Periode, string> = {
  jour: "Jour",
  semaine: "Semaine",
  mois: "Mois",
};

/** La période lue dans une URL, ou `null` si absente ou inconnue. */
export function lirePeriode(valeur: string | null | undefined): Periode | null {
  return PERIODES.find((p) => p === valeur) ?? null;
}

/**
 * Jours couverts (bornes incluses) par la période qui contient `date` :
 * - jour : la date elle-même ;
 * - semaine : du lundi au samedi (la clinique est fermée le dimanche) ;
 * - mois : du 1er au dernier jour du mois civil.
 */
export function plagePeriode(periode: Periode, date: string): { du: string; au: string } {
  if (periode === "jour") return { du: date, au: date };
  if (periode === "semaine") return plageSemaine(date);
  return plageMois(date);
}

/**
 * Date de référence de la période suivante (`sens` = 1) ou précédente (-1) :
 * - jour : jour ouvré voisin, le dimanche est sauté ;
 * - semaine : même jour, 7 jours plus tôt ou plus tard ;
 * - mois : 1er du mois voisin.
 */
export function decalerPeriode(periode: Periode, date: string, sens: 1 | -1): string {
  if (periode === "semaine") return ajouterJours(date, 7 * sens);
  if (periode === "mois") return debutMois(date, sens);
  const voisin = ajouterJours(date, sens);
  return jourDeSemaine(voisin) === 7 ? ajouterJours(voisin, sens) : voisin;
}

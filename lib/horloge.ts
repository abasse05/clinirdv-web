/*
 * Horloge unique de l'application (serveur et navigateur).
 *
 * « Maintenant » est soit figé (mode démo : lundi 7 décembre 2026, 09h20, comme le prototype),
 * soit l'heure réelle. Le serveur décide (lib/server/horloge.ts) et transmet `figee` au navigateur
 * (components/horloge/HorlogeProvider.tsx) : les deux côtés calculent donc la même journée.
 * Un écran n'appelle jamais `new Date()` pour « maintenant » : il utilise `useMaintenant()`.
 *
 * Les jours sont manipulés en chaînes ISO « 2026-12-07 », dans le fuseau d'Abidjan.
 */

/** Fuseau de la clinique (UTC+0, sans heure d'été). Défini ici, réexporté par lib/format.ts. */
export const FUSEAU = "Africa/Abidjan";

/** Instant figé du mode démo : lundi 7 décembre 2026, 09h20 à Abidjan (UTC+0). */
export const INSTANT_DEMO = "2026-12-07T09:20:00Z";

/** Instant courant : l'instant figé s'il y en a un, sinon l'heure réelle. */
export function instant(figee: string | null): Date {
  return figee ? new Date(figee) : new Date();
}

const partiesJour = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: FUSEAU,
});

/** Jour ISO « 2026-12-07 » d'un instant, dans le fuseau de la clinique. */
export function jourIso(date: Date): string {
  const p = Object.fromEntries(partiesJour.formatToParts(date).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

const RE_JOUR = /^\d{4}-\d{2}-\d{2}$/;

/** Vrai pour une date ISO « AAAA-MM-JJ » qui existe au calendrier. */
export function estJourIso(valeur: string): boolean {
  if (!RE_JOUR.test(valeur)) return false;
  const d = new Date(`${valeur}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valeur;
}

/** « 2026-12-07 » + 3 → « 2026-12-10 » (calcul en UTC, sans effet d'heure d'été). */
export function ajouterJours(jour: string, n: number): string {
  const d = new Date(`${jour}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Nombre de jours de `du` à `au` (0 si même jour, négatif si `au` précède `du`). */
export function ecartJours(du: string, au: string): number {
  return Math.round((Date.parse(`${au}T00:00:00Z`) - Date.parse(`${du}T00:00:00Z`)) / 86_400_000);
}

/** 1 = lundi … 7 = dimanche. */
export function jourDeSemaine(jour: string): number {
  const j = new Date(`${jour}T00:00:00Z`).getUTCDay();
  return j === 0 ? 7 : j;
}

/** Lundi de la semaine du jour donné. */
export function debutSemaine(jour: string): string {
  return ajouterJours(jour, 1 - jourDeSemaine(jour));
}

/** Semaine de la clinique : du lundi au samedi (fermée le dimanche). */
export function plageSemaine(jour: string): { du: string; au: string } {
  const du = debutSemaine(jour);
  return { du, au: ajouterJours(du, 5) };
}

/**
 * Numéro de semaine ISO 8601 (semaines du lundi au dimanche ; la semaine 1 contient le premier jeudi de l'année).
 * « 2026-12-07 » → 50.
 */
export function numeroSemaine(jour: string): number {
  const jeudi = ajouterJours(jour, 4 - jourDeSemaine(jour));
  return Math.floor(ecartJours(`${jeudi.slice(0, 4)}-01-01`, jeudi) / 7) + 1;
}

/** Premier jour du mois de `jour`, décalé de `n` mois : (« 2026-12-07 », -1) → « 2026-11-01 ». */
export function debutMois(jour: string, n = 0): string {
  const d = new Date(`${jour.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

/** Mois civil de `jour` : du 1er au dernier jour. */
export function plageMois(jour: string): { du: string; au: string } {
  return { du: debutMois(jour), au: ajouterJours(debutMois(jour, 1), -1) };
}

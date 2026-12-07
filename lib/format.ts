/**
 * Formatage français des dates et heures, fuseau d'Abidjan (UTC+0, sans heure d'été).
 * Exemples : "lundi 7 décembre 2026", "09h30", "lun. 7", "45 ans".
 */

export const FUSEAU = "Africa/Abidjan";

const dateLongue = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: FUSEAU,
});

const dateSimple = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: FUSEAU });
const jourMoisLong = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: FUSEAU });
const jourDate = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: FUSEAU });
const dateCourte = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: FUSEAU });
const jourSemaine = new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: FUSEAU });
const jourSemaineLong = new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: FUSEAU });
const jourMois = new Intl.DateTimeFormat("fr-FR", { day: "numeric", timeZone: FUSEAU });
const jourCourt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: FUSEAU });
const heures = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: FUSEAU });

function toDate(value: string | Date): Date {
  return typeof value === "string" ? new Date(value.length === 10 ? `${value}T12:00:00Z` : value) : value;
}

/** "lundi 7 décembre 2026" */
export function formatDateLongue(value: string | Date): string {
  return dateLongue.format(toDate(value));
}

/** "Lundi 7 décembre 2026" (majuscule initiale, pour un titre). */
export function formatDateTitre(value: string | Date): string {
  const s = formatDateLongue(value);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "12 août 2026" (dernière visite) */
export function formatDateSimple(value: string | Date): string {
  return dateSimple.format(toDate(value));
}

/** "4 décembre" (« Pris par Yapi Adjoua, le 4 décembre ») */
export function formatJourMois(value: string | Date): string {
  return jourMoisLong.format(toDate(value));
}

/** "lundi 14 décembre" (prochaine consultation) */
export function formatJourDate(value: string | Date): string {
  return jourDate.format(toDate(value));
}

/** "7 déc. 2026" */
export function formatDateCourte(value: string | Date): string {
  return dateCourte.format(toDate(value));
}

/** "lun. 7 déc." (listes, journal d'audit) */
export function formatJourCourt(value: string | Date): string {
  return jourCourt.format(toDate(value));
}

/** "09h30" */
export function formatHeure(value: string | Date): string {
  const [h, m] = heures.format(toDate(value)).split(":");
  return `${h}h${m}`;
}

/** "09h30 – 10h00" */
export function formatPlage(debut: string | Date, fin: string | Date): string {
  return `${formatHeure(debut)} – ${formatHeure(fin)}`;
}

/** { court: "lun.", long: "lundi", numero: "7" } pour une barre de jours. */
export function formatJour(value: string | Date) {
  const d = toDate(value);
  return { court: jourSemaine.format(d), long: jourSemaineLong.format(d), numero: jourMois.format(d) };
}

/** Âge révolu à une date donnée. */
export function calculerAge(dateNaissance: string, auJour: Date = new Date()): number {
  const n = toDate(dateNaissance);
  let age = auJour.getUTCFullYear() - n.getUTCFullYear();
  const avantAnniversaire =
    auJour.getUTCMonth() < n.getUTCMonth() ||
    (auJour.getUTCMonth() === n.getUTCMonth() && auJour.getUTCDate() < n.getUTCDate());
  if (avantAnniversaire) age -= 1;
  return age;
}

/** "45 ans", "8 mois" pour un nourrisson. */
export function formatAge(dateNaissance: string, auJour: Date = new Date()): string {
  const age = calculerAge(dateNaissance, auJour);
  if (age >= 1) return `${age} an${age > 1 ? "s" : ""}`;
  const n = toDate(dateNaissance);
  const mois = (auJour.getUTCFullYear() - n.getUTCFullYear()) * 12 + auJour.getUTCMonth() - n.getUTCMonth();
  return `${Math.max(mois, 0)} mois`;
}

/** "dans 10 min", "dans 1 h 40", "il y a 5 min" */
export function formatRelatif(cible: string | Date, maintenant: Date = new Date()): string {
  const diff = Math.round((toDate(cible).getTime() - maintenant.getTime()) / 60000);
  const abs = Math.abs(diff);
  const texte = abs < 60 ? `${abs} min` : `${Math.floor(abs / 60)} h${abs % 60 ? ` ${String(abs % 60).padStart(2, "0")}` : ""}`;
  return diff >= 0 ? `dans ${texte}` : `il y a ${texte}`;
}

/** Initiales pour un avatar : "Kouassi Aya" → "KA", "Dr N'Guessan Paul" → "NP". */
export function initiales(nomComplet: string): string {
  return nomComplet
    .replace(/^Dr\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((mot) => mot.charAt(0).toUpperCase())
    .join("");
}

/**
 * Prénom d'usage pour une salutation : « Yapi Adjoua » → « Adjoua », « Dr N'Guessan Paul » → « Paul ».
 * Convention ivoirienne nom puis prénoms : le premier prénom suit le nom ; un nom seul est renvoyé tel quel.
 */
export function prenomDe(nomComplet: string): string {
  const mots = nomComplet.replace(/^Dr\.?\s+/i, "").split(/\s+/).filter(Boolean);
  return mots[1] ?? mots[0] ?? "";
}

/** "Kouassi Aya" à partir d'un patient. */
export function nomPatient(p: { nom: string; prenoms: string }): string {
  return `${p.nom} ${p.prenoms}`;
}

/** "Dr N'Guessan Paul" à partir d'un médecin. */
export function nomMedecin(m: { nom: string; prenoms: string }): string {
  return `Dr ${m.nom} ${m.prenoms}`;
}

/** Sexe abrégé pour une ligne courte (carte de l'en-tête mobile) : « H » ou « F ». */
export function sexeCourt(sexe: "Homme" | "Femme"): string {
  return sexe === "Femme" ? "F" : "H";
}

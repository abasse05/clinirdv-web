/**
 * Formatage français des dates et heures, fuseau d'Abidjan (UTC+0, sans heure d'été).
 * Exemples : "lundi 7 décembre 2026", "09h30", "lun. 7", "45 ans".
 */

import { FUSEAU, ajouterJours, jourIso, numeroSemaine } from "./horloge";
import type { Periode } from "./periodes";

export { FUSEAU };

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
const dateNumerique = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: FUSEAU });
const nombreEntier = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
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

/** "14/03/1981" (date de naissance : saisie, journal d'audit) */
export function formatDateNumerique(value: string | Date): string {
  return dateNumerique.format(toDate(value));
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

/**
 * Jour d'un instant, relatif à aujourd'hui (jour ISO) : « aujourd’hui », « demain », sinon « mardi 8 décembre ».
 * Pour « Premier créneau libre : demain à 08h30 ».
 */
export function formatJourProche(value: string | Date, aujourdhui: string): string {
  const jour = jourIso(toDate(value));
  if (jour === aujourdhui) return "aujourd’hui";
  if (jour === ajouterJours(aujourdhui, 1)) return "demain";
  return formatJourDate(value);
}

/** « aujourd’hui à 11h30 », « demain à 08h30 », « mardi 8 décembre à 08h30 ». */
export function formatJourHeureProche(value: string | Date, aujourdhui: string): string {
  return `${formatJourProche(value, aujourdhui)} à ${formatHeure(value)}`;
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
  // Mois révolus : le mois en cours ne compte qu'une fois le quantième de naissance atteint.
  const mois =
    (auJour.getUTCFullYear() - n.getUTCFullYear()) * 12 + auJour.getUTCMonth() - n.getUTCMonth() - (auJour.getUTCDate() < n.getUTCDate() ? 1 : 0);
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

/**
 * Mot accordé en nombre : singulier pour 0 et 1, pluriel au-delà (règle française).
 * `accorder(2, "absent")` → « absents » ; pluriel irrégulier en 3e argument.
 */
export function accorder(n: number, mot: string, pluriel = `${mot}s`): string {
  return Math.abs(n) >= 2 ? pluriel : mot;
}

/** Nombre suivi du mot accordé : « 0 annulé », « 1 absent », « 2 absents », « 3 RDV annulés ». */
export function formatCompte(n: number, mot: string, pluriel?: string): string {
  return `${n} ${accorder(n, mot, pluriel)}`;
}

/**
 * Motif d'inactivité d'un médecin, abrégé pour une tuile : première lettre en minuscule, coupé avant « jusqu’ » :
 * « En congé jusqu’au lundi 14 décembre » → « en congé ». Un motif sans « jusqu’ » est renvoyé entier
 * (l'écran le tronque si besoin). Le motif complet reste lu par les lecteurs d'écran.
 */
export function motifCourt(motif: string): string {
  const court = motif.split(/\s+jusqu['’]/)[0].trim();
  return court.charAt(0).toLowerCase() + court.slice(1);
}

/**
 * Heure d'horaire « HH:mm » en forme courte : « 08:00 » → « 08h », « 14:30 » → « 14h30 ».
 * Pour les horaires de consultation (« 08h–12h ») ; un instant passe par `formatHeure`.
 */
export function formatHeureHoraire(heure: string): string {
  const [h, m] = heure.split(":");
  return m === "00" ? `${h}h` : `${h}h${m}`;
}

const jourMoisCourt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: FUSEAU });
const jourMoisCourtAnnee = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: FUSEAU });

/** « 7 déc. » (même année que `aujourdhui`), sinon « 27 nov. 2025 ». */
function jourMoisAbrege(value: string | Date, aujourdhui: string): string {
  const d = toDate(value);
  return jourIso(d).slice(0, 4) === aujourdhui.slice(0, 4) ? jourMoisCourt.format(d) : jourMoisCourtAnnee.format(d);
}

/**
 * Dernière connexion d'un compte, relative à aujourd'hui (jour ISO) : « aujourd’hui 08h10 », « hier 17h40 »,
 * « samedi 5 déc. » dans les 6 derniers jours, sinon « 27 nov. » (« 27 nov. 2025 » une autre année),
 * « jamais » sans connexion.
 */
export function formatDerniereConnexion(value: string | Date | null | undefined, aujourdhui: string): string {
  if (!value) return "jamais";
  const jour = jourIso(toDate(value));
  if (jour === aujourdhui) return `aujourd’hui ${formatHeure(value)}`;
  if (jour === ajouterJours(aujourdhui, -1)) return `hier ${formatHeure(value)}`;
  if (jour < aujourdhui && jour >= ajouterJours(aujourdhui, -6)) return `${jourSemaineLong.format(toDate(value))} ${jourMoisCourt.format(toDate(value))}`;
  return jourMoisAbrege(value, aujourdhui);
}

/** « désactivé le 7 déc. » (« le 27 nov. 2025 » une autre année). */
export function formatDesactivation(value: string | Date, aujourdhui: string): string {
  return `désactivé le ${jourMoisAbrege(value, aujourdhui)}`;
}

/** Nombre entier à la française : « 1 248 » (espace fine insécable), pour un compteur. */
export function formatNombre(n: number): string {
  return nombreEntier.format(n);
}

/** Sexe abrégé pour une ligne courte (carte de l'en-tête mobile) : « H » ou « F ». */
export function sexeCourt(sexe: "Homme" | "Femme"): string {
  return sexe === "Femme" ? "F" : "H";
}

/* ------------------------------------------------------------------ */
/* Périodes et statistiques (vue d'ensemble Admin)                     */
/* ------------------------------------------------------------------ */

const moisSeul = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: FUSEAU });
const moisAnnee = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: FUSEAU });
const entier = new Intl.NumberFormat("fr-FR");

const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);
/** « 1er », « 7 » : quantième d'un jour ISO. */
const quantieme = (jour: string) => {
  const n = jourMois.format(toDate(jour));
  return n === "1" ? "1er" : n;
};

/** « Décembre » : mois d'un jour, majuscule initiale, sans l'année (titre de l'agenda sur mobile). */
export function formatMois(jour: string): string {
  return majuscule(moisSeul.format(toDate(jour)));
}

/**
 * Plage de jours ISO : "du 7 au 12 décembre 2026", "du 30 novembre au 5 décembre 2026",
 * "du 28 décembre 2026 au 2 janvier 2027". `avecAnnee: false` : "du 7 au 12 décembre"
 * (l'année reste affichée si la plage change d'année).
 */
export function formatPlageJours(du: string, au: string, avecAnnee = true): string {
  const mois = (jour: string) => moisSeul.format(toDate(jour));
  if (du.slice(0, 4) !== au.slice(0, 4)) {
    return `du ${quantieme(du)} ${mois(du)} ${du.slice(0, 4)} au ${quantieme(au)} ${mois(au)} ${au.slice(0, 4)}`;
  }
  const annee = avecAnnee ? ` ${au.slice(0, 4)}` : "";
  if (du.slice(0, 7) !== au.slice(0, 7)) return `du ${quantieme(du)} ${mois(du)} au ${quantieme(au)} ${mois(au)}${annee}`;
  return `du ${quantieme(du)} au ${quantieme(au)} ${mois(au)}${annee}`;
}

/**
 * Titre d'une période :
 * - jour : "Lundi 7 décembre 2026" (court : "Lundi 7 décembre") ;
 * - semaine : "Semaine 50 · du 7 au 12 décembre 2026" (court : "Semaine du 7 au 12 décembre") ;
 * - mois : "Décembre 2026".
 */
export function formatPeriode(periode: Periode, { du, au }: { du: string; au: string }, forme: "long" | "court" = "long"): string {
  if (periode === "jour") return majuscule(forme === "long" ? formatDateLongue(du) : formatJourDate(du));
  if (periode === "semaine") {
    return forme === "long" ? `Semaine ${numeroSemaine(du)} · ${formatPlageJours(du, au)}` : `Semaine ${formatPlageJours(du, au, false)}`;
  }
  return majuscule(moisAnnee.format(toDate(du)));
}

/** Période de comparaison, en minuscules : "lundi 30 novembre", "semaine 49", "novembre 2026". */
export function formatPeriodeComparaison(periode: Periode, { du }: { du: string }): string {
  if (periode === "jour") return formatJourDate(du);
  if (periode === "semaine") return `semaine ${numeroSemaine(du)}`;
  return moisAnnee.format(toDate(du));
}

/**
 * 0.1304 → "13,0 %" (1 décimale par défaut). L'espace fine insécable est écrite ici, et non laissée à `Intl`
 * (dont le caractère varie selon la version d'ICU, donc entre le serveur et le navigateur).
 */
export function formatPourcentage(valeur: number, decimales = 1): string {
  const nombre = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
  return `${nombre.format(valeur * 100)}\u202f%`;
}

/**
 * Variation relative arrondie à l'entier, signe toujours affiché : 0.1311 → "+13 %", -0.05 → "−5 %"
 * (vrai signe moins), et "stable" quand l'arrondi donne 0.
 */
export function formatVariation(valeur: number): string {
  const points = Math.round(Math.abs(valeur) * 100);
  if (points === 0) return "stable";
  return `${valeur > 0 ? "+" : "\u2212"}${entier.format(points)}\u202f%`;
}

/** Libellés d'une barre de jour (histogramme) : { libelle: "Lun 7", court: "lun", long: "lundi 7 décembre" }. */
export function formatBarreJour(jour: string): { libelle: string; court: string; long: string } {
  const { court, numero } = formatJour(jour);
  const abrege = court.replace(/\.$/, "");
  return { libelle: `${majuscule(abrege)} ${numero}`, court: abrege, long: formatJourDate(jour) };
}

/**
 * Libellés d'une tranche horaire (histogramme) : "08:00" → { libelle: "08h", court: "8h", long: "de 08h à 09h" }.
 * `court` sert sous 1024 px, où 9 barres tiennent sur 375 px.
 */
export function formatBarreHeure(heure: string): { libelle: string; court: string; long: string } {
  const h = Number(heure.slice(0, 2));
  const deux = (n: number) => String(n).padStart(2, "0");
  return { libelle: `${deux(h)}h`, court: `${h}h`, long: `de ${deux(h)}h à ${deux(h + 1)}h` };
}

/** Libellés d'une barre de semaine (vue Mois) : { libelle: "S49", long: "semaine 49, du 1er au 5 décembre" }. */
export function formatBarreSemaine(numero: number, du: string, au: string): { libelle: string; long: string } {
  return { libelle: `S${numero}`, long: `semaine ${numero}, ${du === au ? `le ${quantieme(du)} ${moisSeul.format(toDate(du))}` : formatPlageJours(du, au, false)}` };
}

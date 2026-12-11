import { formatDateNumerique, formatHeureHoraire, formatJourDate, nomMedecin } from "./format";
import { estJourIso, jourDeSemaine, jourIso } from "./horloge";
import { nettoyerTexte } from "./patients";
import {
  DUREES_CRENEAU,
  type ChangementChamp,
  type DonneesMedecin,
  type JourSemaine,
  type Medecin,
  type PlageHoraire,
  type RdvAReprogrammer,
  type RendezVous,
} from "./types";

/*
 * Règles pures des fiches médecins, partagées par les routes /api/medecins et l'écran d'administration :
 * validation des horaires (plages, pause), de la fiche, RDV à reprogrammer, résumés et différences (journal).
 * Règles côté API .NET : docs/api/regles-medecins.md. Tests : lib/medecins.test.ts.
 *
 * Horaires : au plus deux plages par jour, du lundi (1) au samedi (6) ; l'écart entre les deux est la pause.
 * Abidjan est en UTC+0 : l'heure locale d'un horaire est l'heure UTC d'un RDV.
 */

export const JOURS_SEMAINE = [1, 2, 3, 4, 5, 6] as const satisfies readonly JourSemaine[];

export const JOUR_LIBELLES: Record<JourSemaine, { court: string; abrege: string; long: string }> = {
  1: { court: "Lun", abrege: "Lun.", long: "Lundi" },
  2: { court: "Mar", abrege: "Mar.", long: "Mardi" },
  3: { court: "Mer", abrege: "Mer.", long: "Mercredi" },
  4: { court: "Jeu", abrege: "Jeu.", long: "Jeudi" },
  5: { court: "Ven", abrege: "Ven.", long: "Vendredi" },
  6: { court: "Sam", abrege: "Sam.", long: "Samedi" },
};

export const NOM_MEDECIN_MAX = 80;
export const PRENOMS_MEDECIN_MAX = 120;
export const SPECIALITE_MAX = 60;
export const MOTIF_INACTIVITE_MAX = 60;
/** Plages par jour : matin et après-midi. */
export const PLAGES_PAR_JOUR_MAX = 2;
/** Bornes de la journée de consultation et pas des heures (minutes). */
export const HEURE_OUVERTURE = "06:00";
export const HEURE_FERMETURE = "21:00";
export const PAS_HORAIRE = 5;
/** Heure qui sépare le matin de l'après-midi (affichage de la grille seulement). */
export const DEBUT_APRES_MIDI = "13:00";

/** Motifs proposés à la désactivation (saisie libre possible). */
export const SUGGESTIONS_MOTIF_INACTIVITE = ["En congé", "En formation", "Arrêt maladie", "Ne consulte plus"] as const;
/** Spécialités proposées (saisie libre possible). */
export const SUGGESTIONS_SPECIALITE = ["Médecine générale", "Pédiatrie", "Gynécologie", "Cardiologie", "Ophtalmologie"] as const;

export const CHAMPS_MEDECIN = ["nom", "prenoms", "specialite", "dureeCreneau", "horaires", "actif", "motifInactivite", "dateRetour"] as const;
export type ChampMedecin = (typeof CHAMPS_MEDECIN)[number];

export const CHAMP_MEDECIN_LIBELLES: Record<ChampMedecin, string> = {
  nom: "Nom",
  prenoms: "Prénoms",
  specialite: "Spécialité",
  dureeCreneau: "Durée de créneau",
  horaires: "Horaires",
  actif: "Statut",
  motifInactivite: "Motif d’inactivité",
  dateRetour: "Date de retour",
};

export type ErreursMedecin = Partial<Record<ChampMedecin, string>>;
export type ErreursHoraires = Partial<Record<JourSemaine, string>>;

/* ------------------------------------------------------------------ */
/* Heures                                                              */
/* ------------------------------------------------------------------ */

const RE_HEURE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Minutes depuis minuit d'une heure « 08:30 ». */
export function minutesDe(heure: string): number {
  return Number(heure.slice(0, 2)) * 60 + Number(heure.slice(3, 5));
}

/** « 08:30 » à partir de minutes depuis minuit. */
export function heureDe(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Heures proposées dans les listes de choix : de 06:00 à 21:00, toutes les 15 minutes. */
export const HEURES_PROPOSEES: readonly string[] = Array.from(
  { length: (minutesDe(HEURE_FERMETURE) - minutesDe(HEURE_OUVERTURE)) / 15 + 1 },
  (_, i) => heureDe(minutesDe(HEURE_OUVERTURE) + i * 15),
);

/* ------------------------------------------------------------------ */
/* Horaires                                                            */
/* ------------------------------------------------------------------ */

const estJourSemaine = (v: unknown): v is JourSemaine => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 6;

/** Erreur d'une plage seule, ou `null`. */
function erreurPlage(p: PlageHoraire, dureeCreneau: number): string | null {
  if (!RE_HEURE.test(p.debut) || !RE_HEURE.test(p.fin)) return "heure invalide (format hh:mm).";
  const d = minutesDe(p.debut);
  const f = minutesDe(p.fin);
  if (d % PAS_HORAIRE || f % PAS_HORAIRE) return `les heures vont de ${PAS_HORAIRE} en ${PAS_HORAIRE} minutes.`;
  if (d < minutesDe(HEURE_OUVERTURE) || f > minutesDe(HEURE_FERMETURE)) {
    return `les consultations ont lieu entre ${formatHeureHoraire(HEURE_OUVERTURE)} et ${formatHeureHoraire(HEURE_FERMETURE)}.`;
  }
  if (f <= d) return "la fin doit suivre le début.";
  if (dureeCreneau > 0 && f - d < dureeCreneau) return `une plage doit contenir au moins un créneau de ${dureeCreneau} min.`;
  return null;
}

/**
 * Horaires d'une fiche : liste de plages { jour 1–6, debut, fin } au format « hh:mm ».
 * Règles : heures de 5 en 5 minutes entre 06h et 21h, fin après le début, au moins un créneau par plage,
 * au plus deux plages par jour, sans chevauchement, et une vraie pause entre elles (deux plages bout à bout
 * forment une seule plage : il faut les réunir). Renvoie les plages triées (jour, début), ou les erreurs par jour.
 */
export function validerHoraires(
  valeur: unknown,
  dureeCreneau: number,
): { ok: true; horaires: PlageHoraire[] } | { ok: false; erreur: string; jours: ErreursHoraires } {
  if (!Array.isArray(valeur) || valeur.length > JOURS_SEMAINE.length * PLAGES_PAR_JOUR_MAX) {
    return { ok: false, erreur: "Horaires invalides.", jours: {} };
  }
  const plages: PlageHoraire[] = [];
  for (const brut of valeur) {
    const p = brut as Record<string, unknown> | null;
    if (!p || typeof p !== "object" || !estJourSemaine(p.jour) || typeof p.debut !== "string" || typeof p.fin !== "string") {
      return { ok: false, erreur: "Horaires invalides : chaque plage a un jour (1 à 6), un début et une fin.", jours: {} };
    }
    plages.push({ jour: p.jour, debut: p.debut, fin: p.fin });
  }

  const jours: ErreursHoraires = {};
  for (const jour of JOURS_SEMAINE) {
    const duJour = plages.filter((p) => p.jour === jour).sort((a, b) => a.debut.localeCompare(b.debut));
    let erreur: string | null = null;
    for (const p of duJour) {
      erreur = erreurPlage(p, dureeCreneau);
      if (erreur) break;
    }
    if (!erreur && duJour.length > PLAGES_PAR_JOUR_MAX) erreur = "deux plages au plus (matin et après-midi).";
    if (!erreur && duJour.length === 2) {
      const [a, b] = duJour;
      if (minutesDe(a.fin) > minutesDe(b.debut)) erreur = "les deux plages se chevauchent.";
      else if (a.fin === b.debut) erreur = "aucune pause entre les deux plages : réunissez-les en une seule.";
    }
    if (erreur) jours[jour] = `${JOUR_LIBELLES[jour].long} : ${erreur}`;
  }
  const premiere = JOURS_SEMAINE.find((j) => jours[j]);
  if (premiere) return { ok: false, erreur: jours[premiere]!, jours };
  return { ok: true, horaires: trierPlages(plages) };
}

/** Plages triées par jour puis par début. */
export function trierPlages(plages: readonly PlageHoraire[]): PlageHoraire[] {
  return [...plages].sort((a, b) => a.jour - b.jour || a.debut.localeCompare(b.debut));
}

/** Plages d'un jour, triées. */
export function plagesDuJour(horaires: readonly PlageHoraire[], jour: JourSemaine): PlageHoraire[] {
  return trierPlages(horaires.filter((p) => p.jour === jour));
}

/**
 * Plages d'un jour rangées en demi-journées (grille Matin / Après-midi) : avec deux plages, la première est
 * le matin ; avec une seule, elle va au matin si elle commence avant 13h, sinon à l'après-midi.
 */
export function demiJournees(horaires: readonly PlageHoraire[], jour: JourSemaine): { matin: PlageHoraire | null; apresMidi: PlageHoraire | null } {
  const duJour = plagesDuJour(horaires, jour);
  if (duJour.length >= 2) return { matin: duJour[0], apresMidi: duJour[1] };
  const seule = duJour[0];
  if (!seule) return { matin: null, apresMidi: null };
  return seule.debut < DEBUT_APRES_MIDI ? { matin: seule, apresMidi: null } : { matin: null, apresMidi: seule };
}

/** Remplace les plages d'un jour (édition d'une journée) ; les autres jours sont conservés. */
export function remplacerJour(horaires: readonly PlageHoraire[], jour: JourSemaine, plages: readonly Omit<PlageHoraire, "jour">[]): PlageHoraire[] {
  return trierPlages([...horaires.filter((p) => p.jour !== jour), ...plages.map((p) => ({ jour, debut: p.debut, fin: p.fin }))]);
}

/** Nombre de demi-journées (plages) et de créneaux par semaine. */
export function compterCreneaux(horaires: readonly PlageHoraire[], dureeCreneau: number): { demiJournees: number; creneaux: number } {
  if (dureeCreneau <= 0) return { demiJournees: horaires.length, creneaux: 0 };
  const creneaux = horaires.reduce((n, p) => n + Math.max(0, Math.floor((minutesDe(p.fin) - minutesDe(p.debut)) / dureeCreneau)), 0);
  return { demiJournees: horaires.length, creneaux };
}

/** « 08h–12h, 14h–17h » : plages d'un jour. */
export function formatPlagesJour(plages: readonly Pick<PlageHoraire, "debut" | "fin">[]): string {
  return plages.map((p) => `${formatHeureHoraire(p.debut)}–${formatHeureHoraire(p.fin)}`).join(", ");
}

/** « Lun – ven », « Lun, mer, ven », « Lun – mer, ven » : jours (triés) en suites abrégées. */
export function formatJours(jours: readonly JourSemaine[]): string {
  const suites: JourSemaine[][] = [];
  for (const j of [...jours].sort()) {
    const derniere = suites.at(-1);
    if (derniere && derniere.at(-1)! + 1 === j) derniere.push(j);
    else suites.push([j]);
  }
  const morceaux = suites.flatMap((s) =>
    s.length >= 3 ? [`${JOUR_LIBELLES[s[0]].court} – ${JOUR_LIBELLES[s.at(-1)!].court.toLowerCase()}`] : s.map((j) => JOUR_LIBELLES[j].court.toLowerCase()),
  );
  const texte = morceaux.join(", ");
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

/**
 * Résumé des horaires d'une semaine (listes) : les jours aux mêmes plages sont regroupés.
 * « Lun – ven · 08h–12h, 14h–17h » ; « Lun · 08h–12h, 14h–16h ; mar – ven · 08h–12h, 14h–17h » ; « Aucun horaire ».
 */
export function resumeHoraires(horaires: readonly PlageHoraire[]): string {
  const groupes = new Map<string, JourSemaine[]>();
  for (const jour of JOURS_SEMAINE) {
    const duJour = plagesDuJour(horaires, jour);
    if (!duJour.length) continue;
    const cle = formatPlagesJour(duJour);
    groupes.set(cle, [...(groupes.get(cle) ?? []), jour]);
  }
  if (!groupes.size) return "Aucun horaire";
  return [...groupes]
    .map(([plages, jours], i) => {
      const j = formatJours(jours);
      return `${i === 0 ? j : j.charAt(0).toLowerCase() + j.slice(1)} · ${plages}`;
    })
    .join(" ; ");
}

/* ------------------------------------------------------------------ */
/* Fiche                                                               */
/* ------------------------------------------------------------------ */

const RE_NOM = /^[\p{L}\p{M}][\p{L}\p{M} '’.-]*$/u;

function texteObligatoire(valeur: unknown, max: number, libelle: string, nom = false): { ok: true; texte: string } | { ok: false; erreur: string } {
  if (typeof valeur !== "string" || !nettoyerTexte(valeur)) return { ok: false, erreur: `${libelle} est obligatoire.` };
  const texte = nettoyerTexte(valeur);
  if (texte.length > max) return { ok: false, erreur: `${max} caractères au plus.` };
  if (nom && !RE_NOM.test(texte)) return { ok: false, erreur: "Lettres, espaces, apostrophes et traits d’union uniquement." };
  return { ok: true, texte };
}

/**
 * Fiche médecin saisie (création, modification complète) → données validées, ou erreurs par champ.
 * Nom (sans « Dr »), prénoms, spécialité, durée de créneau (`DUREES_CRENEAU`), horaires (`validerHoraires`).
 * Actif : au moins une plage. Inactif : motif obligatoire (60 caractères au plus), date de retour facultative,
 * postérieure à aujourd'hui ; les horaires sont gardés pour la réactivation. Actif : motif et date effacés.
 */
export function validerMedecin(corps: Record<string, unknown>, maintenant: Date): { ok: true; donnees: DonneesMedecin } | { ok: false; erreurs: ErreursMedecin } {
  const erreurs: ErreursMedecin = {};
  const nom = texteObligatoire(typeof corps.nom === "string" ? corps.nom.replace(/^Dr\.?\s+/i, "") : corps.nom, NOM_MEDECIN_MAX, "Le nom", true);
  if (!nom.ok) erreurs.nom = nom.erreur;
  const prenoms = texteObligatoire(corps.prenoms, PRENOMS_MEDECIN_MAX, "Les prénoms", true);
  if (!prenoms.ok) erreurs.prenoms = prenoms.erreur;
  const specialite = texteObligatoire(corps.specialite, SPECIALITE_MAX, "La spécialité");
  if (!specialite.ok) erreurs.specialite = specialite.erreur;

  const duree = corps.dureeCreneau;
  const dureeValide = typeof duree === "number" && (DUREES_CRENEAU as readonly number[]).includes(duree);
  if (!dureeValide) erreurs.dureeCreneau = `Choisissez une durée parmi ${DUREES_CRENEAU.join(", ")} minutes.`;

  if (typeof corps.actif !== "boolean") erreurs.actif = "Indiquez si le médecin est actif.";
  const actif = corps.actif === true;

  const horaires = validerHoraires(corps.horaires, dureeValide ? (duree as number) : 0);
  if (!horaires.ok) erreurs.horaires = horaires.erreur;
  else if (actif && horaires.horaires.length === 0) erreurs.horaires = "Un médecin actif consulte au moins une demi-journée par semaine.";

  let motifInactivite: string | null = null;
  let dateRetour: string | null = null;
  if (corps.actif === false) {
    const motif = texteObligatoire(corps.motifInactivite, MOTIF_INACTIVITE_MAX, "Le motif");
    if (!motif.ok) erreurs.motifInactivite = motif.erreur;
    else motifInactivite = motif.texte;
    if (corps.dateRetour !== undefined && corps.dateRetour !== null && corps.dateRetour !== "") {
      if (typeof corps.dateRetour !== "string" || !estJourIso(corps.dateRetour)) erreurs.dateRetour = "Date invalide : utilisez le format jj/mm/aaaa.";
      else if (corps.dateRetour <= jourIso(maintenant)) erreurs.dateRetour = "La date de retour doit être postérieure à aujourd’hui.";
      else dateRetour = corps.dateRetour;
    }
  }

  if (Object.keys(erreurs).length || !nom.ok || !prenoms.ok || !specialite.ok || !horaires.ok) return { ok: false, erreurs };
  return {
    ok: true,
    donnees: {
      nom: nom.texte,
      prenoms: prenoms.texte,
      specialite: specialite.texte,
      dureeCreneau: duree as number,
      horaires: horaires.horaires,
      actif,
      motifInactivite,
      dateRetour,
    },
  };
}

/**
 * Date de retour saisie « jj/mm/aaaa » → jour ISO, pour `validerMedecin` ; vide → `null` ; autre texte rendu tel quel
 * (la validation le refuse avec le message du format).
 */
export function isoDeSaisie(valeur: string): string | null {
  const texte = valeur.trim();
  if (!texte) return null;
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(texte);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : texte;
}

/** Données saisissables d'une fiche existante. */
export function donneesMedecinDe(m: Medecin): DonneesMedecin {
  return {
    nom: m.nom,
    prenoms: m.prenoms,
    specialite: m.specialite,
    dureeCreneau: m.dureeCreneau,
    horaires: trierPlages(m.horaires),
    actif: m.actif,
    motifInactivite: m.actif ? null : (m.motifInactivite ?? null),
    dateRetour: m.actif ? null : (m.dateRetour ?? null),
  };
}

/**
 * Libellé d'un médecin inactif : « En congé jusqu’au lundi 14 décembre », « En formation », sinon « Inactif ».
 * `null` pour un médecin actif.
 */
export function libelleInactivite(m: Pick<Medecin, "actif" | "motifInactivite" | "dateRetour">): string | null {
  if (m.actif) return null;
  const motif = m.motifInactivite?.trim() || "Inactif";
  return m.dateRetour && estJourIso(m.dateRetour) ? `${motif} jusqu’au ${formatJourDate(m.dateRetour)}` : motif;
}

/* ------------------------------------------------------------------ */
/* RDV à reprogrammer                                                  */
/* ------------------------------------------------------------------ */

type RdvControle = Pick<RendezVous, "id" | "debut" | "fin" | "statut" | "motif"> & {
  medecin: { id: string };
  patient: Pick<RendezVous["patient"], "id" | "nom" | "prenoms" | "telephone">;
};

/** Le RDV tient-il entièrement dans une plage de son jour ? */
export function dansHoraires(horaires: readonly PlageHoraire[], rdv: Pick<RendezVous, "debut" | "fin">): boolean {
  const debut = new Date(rdv.debut);
  const fin = new Date(rdv.fin);
  // Un RDV qui finirait le lendemain dépasse 24h00, donc toute plage (21h00 au plus tard).
  const js = jourDeSemaine(jourIso(debut));
  const d = debut.getUTCHours() * 60 + debut.getUTCMinutes();
  const f = d + Math.round((fin.getTime() - debut.getTime()) / 60_000);
  return horaires.some((p) => p.jour === js && minutesDe(p.debut) <= d && f <= minutesDe(p.fin));
}

/**
 * RDV à reprogrammer d'un médecin : ses RDV `Planifie` pas encore commencés qui ne tiennent plus dans ses horaires,
 * ou tous s'il est inactif. Jamais annulés automatiquement. Un RDV resté dans une plage mais décalé par rapport
 * à la nouvelle grille (autre durée de créneau) n'est pas concerné : l'occupation se calcule par chevauchement.
 * Triés par début.
 */
export function rdvAReprogrammer(
  medecin: Pick<Medecin, "id" | "actif" | "horaires">,
  rdvs: readonly RdvControle[],
  maintenant: Date,
): RdvAReprogrammer[] {
  return rdvs
    .filter(
      (r) =>
        r.medecin.id === medecin.id &&
        r.statut === "Planifie" &&
        Date.parse(r.debut) > maintenant.getTime() &&
        (!medecin.actif || !dansHoraires(medecin.horaires, r)),
    )
    .sort((a, b) => a.debut.localeCompare(b.debut))
    .map((r) => ({
      id: r.id,
      debut: r.debut,
      fin: r.fin,
      motif: r.motif,
      patient: { id: r.patient.id, nom: r.patient.nom, prenoms: r.patient.prenoms, telephone: r.patient.telephone },
      medecin: { id: r.medecin.id },
    }));
}

/**
 * RDV qu'une modification ferait passer « à reprogrammer » : à reprogrammer après, mais pas avant.
 * Seuls ceux-là demandent une confirmation (un médecin déjà inactif dont on change le motif ne redemande rien).
 */
export function nouveauxAReprogrammer(
  avant: Pick<Medecin, "id" | "actif" | "horaires">,
  apres: Pick<Medecin, "id" | "actif" | "horaires">,
  rdvs: readonly RdvControle[],
  maintenant: Date,
): RdvAReprogrammer[] {
  const deja = new Set(rdvAReprogrammer(avant, rdvs, maintenant).map((r) => r.id));
  return rdvAReprogrammer(apres, rdvs, maintenant).filter((r) => !deja.has(r.id));
}

/** Tous les RDV signalés ont-ils été vus et confirmés ? */
export function reprogrammationConfirmee(signales: readonly Pick<RdvAReprogrammer, "id">[], confirmes: readonly string[]): boolean {
  const vus = new Set(confirmes);
  return signales.every((r) => vus.has(r.id));
}

/** `rdvConfirmes` du corps : absent ou `null` → [] ; tableau d'identifiants (500 au plus) ; autre chose → `null` (400). */
export function lireRdvConfirmes(valeur: unknown): string[] | null {
  if (valeur === undefined || valeur === null) return [];
  if (!Array.isArray(valeur) || valeur.length > 500) return null;
  return valeur.every((v) => typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v)) ? (valeur as string[]) : null;
}

/* ------------------------------------------------------------------ */
/* Différences (journal d'audit)                                       */
/* ------------------------------------------------------------------ */

/** Valeur d'un champ telle qu'affichée : « 30 min », « Lun – ven · 08h–12h », « Actif », « 14/12/2026 ». */
export function valeurMedecinAffichee(champ: ChampMedecin, d: DonneesMedecin): string | null {
  switch (champ) {
    case "dureeCreneau":
      return `${d.dureeCreneau} min`;
    case "horaires":
      return resumeHoraires(d.horaires);
    case "actif":
      return d.actif ? "Actif" : "Inactif";
    case "dateRetour":
      return d.dateRetour ? formatDateNumerique(d.dateRetour) : null;
    case "motifInactivite":
      return d.motifInactivite || null;
    default:
      return d[champ] || null;
  }
}

/** Champs modifiés (avant / après) et inchangés ; sans `avant` (création), chaque champ renseigné est un changement. */
export function diffMedecin(
  avant: DonneesMedecin | null,
  apres: DonneesMedecin,
): { changements: ChangementChamp[]; inchanges: { libelle: string; valeur: string | null }[] } {
  const changements: ChangementChamp[] = [];
  const inchanges: { libelle: string; valeur: string | null }[] = [];
  for (const champ of CHAMPS_MEDECIN) {
    const libelle = CHAMP_MEDECIN_LIBELLES[champ];
    const v1 = avant ? valeurMedecinAffichee(champ, avant) : null;
    const v2 = valeurMedecinAffichee(champ, apres);
    // Les horaires se comparent plage à plage (deux résumés identiques peuvent cacher un ordre différent).
    const egal = champ === "horaires" && avant ? JSON.stringify(trierPlages(avant.horaires)) === JSON.stringify(trierPlages(apres.horaires)) : v1 === v2;
    if (egal) {
      if (avant) inchanges.push({ libelle, valeur: v2 });
    } else {
      changements.push({ champ, libelle, avant: v1, apres: v2 });
    }
  }
  return { changements, inchanges };
}

/** Libellé d'un médecin dans le journal : « Dr Koné Mariam · Pédiatrie ». */
export function libelleAuditMedecin(m: Pick<Medecin, "nom" | "prenoms" | "specialite">): string {
  return `${nomMedecin(m)} · ${m.specialite}`;
}

/* ------------------------------------------------------------------ */
/* Liens                                                               */
/* ------------------------------------------------------------------ */

export const ROUTE_ADMIN_MEDECINS = "/admin/medecins";

export type EtatMedecins = { medecin?: string | null; nouveau?: boolean };

/** « /admin/medecins?medecin=m-km », « /admin/medecins?nouveau=1 ». */
export function lienMedecins({ medecin, nouveau }: EtatMedecins = {}): string {
  const params = new URLSearchParams();
  if (nouveau) params.set("nouveau", "1");
  else if (medecin) params.set("medecin", medecin);
  const requete = params.toString();
  return requete ? `${ROUTE_ADMIN_MEDECINS}?${requete}` : ROUTE_ADMIN_MEDECINS;
}

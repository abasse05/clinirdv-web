import { calculerAge, formatDateNumerique } from "./format";
import { estJourIso, jourIso } from "./horloge";
import { digitsOnly, formatInternational, phoneError, toE164 } from "./phone";
import {
  CHAMPS_PATIENT,
  CHAMP_PATIENT_LIBELLES,
  SEXES,
  type ChampPatient,
  type ChangementChamp,
  type DonneesPatient,
  type DoublonPatient,
  type MotifDoublon,
  type Patient,
  type RendezVous,
  type RepereRdv,
} from "./types";

/*
 * Règles pures des dossiers patients, partagées par les routes /api/patients et l'interface :
 * validation de la saisie, recherche, doublons possibles, différences avant / après (journal d'audit).
 * Règles côté API .NET : docs/api/regles-patients.md.
 */

export const NOM_MAX = 80;
export const PRENOMS_MAX = 120;
export const ADRESSE_MAX = 200;
/** Âge au-delà duquel une date de naissance est tenue pour une erreur de saisie. */
export const AGE_MAX = 120;
/** Longueur maximale d'une recherche (`?q=`). */
export const RECHERCHE_MAX = 100;

export type ErreursPatient = Partial<Record<ChampPatient, string>>;

/* ------------------------------------------------------------------ */
/* Noms                                                                */
/* ------------------------------------------------------------------ */

/** Lettres (accents compris), espaces, apostrophes, traits d'union et points ; au moins une lettre. */
const RE_NOM = /^[\p{L}\p{M}][\p{L}\p{M} '’.-]*$/u;

/** Espaces multiples réduits, bords retirés : « Kouassi  Aya » → « Kouassi Aya ». */
export function nettoyerTexte(valeur: string): string {
  return valeur.replace(/\s+/g, " ").trim();
}

/**
 * Forme de comparaison d'un nom : sans accent, en minuscules, apostrophes retirées, traits d'union en espaces.
 * « N’Guessan » → « nguessan », « Jean-Marc » → « jean marc », « Mariétou » → « marietou ».
 */
export function normaliserNom(valeur: string): string {
  return valeur
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’‘`]/g, "")
    .replace(/[-.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/* ------------------------------------------------------------------ */
/* Date de naissance                                                   */
/* ------------------------------------------------------------------ */

/**
 * Masque de saisie jj/mm/aaaa : ne garde que 8 chiffres et pose les barres au fil de la frappe.
 * « 14031981 » → « 14/03/1981 » ; « 140 » → « 14/0 » ; « 14/ » → « 14 » (effacer la barre reste possible).
 */
export function masqueDateSaisie(valeur: string): string {
  const c = valeur.replace(/\D/g, "").slice(0, 8);
  if (c.length <= 2) return c;
  if (c.length <= 4) return `${c.slice(0, 2)}/${c.slice(2)}`;
  return `${c.slice(0, 2)}/${c.slice(2, 4)}/${c.slice(4)}`;
}

/** Message d'erreur d'une date de naissance ISO, ou `null` : date réelle, pas dans le futur, au plus 120 ans. */
const DATE_INVALIDE = "Date invalide : utilisez le format jj/mm/aaaa, par exemple 14/03/1981.";

export function erreurDateNaissance(iso: string, maintenant: Date): string | null {
  if (!iso) return "La date de naissance est obligatoire.";
  if (!estJourIso(iso)) return DATE_INVALIDE;
  if (iso > jourIso(maintenant)) return "La date de naissance ne peut pas être dans le futur.";
  if (calculerAge(iso, maintenant) > AGE_MAX) return `Vérifiez l’année : plus de ${AGE_MAX} ans.`;
  return null;
}

/**
 * Date saisie « jj/mm/aaaa » (ou avec « - », « . ») → date ISO, ou le message d'erreur.
 * Refuse une date impossible (31/02), une date future et un âge de plus de 120 ans.
 */
export function lireDateSaisie(valeur: string, maintenant: Date): { ok: true; iso: string } | { ok: false; erreur: string } {
  const texte = valeur.trim();
  if (!texte) return { ok: false, erreur: "La date de naissance est obligatoire." };
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(texte);
  if (!m) return { ok: false, erreur: DATE_INVALIDE };
  const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const erreur = erreurDateNaissance(iso, maintenant);
  return erreur ? { ok: false, erreur } : { ok: true, iso };
}

/** Date ISO → saisie « jj/mm/aaaa » (pré-remplissage du formulaire de modification). */
export function dateSaisie(iso: string): string {
  return estJourIso(iso) ? formatDateNumerique(iso) : "";
}

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

const texteDe = (v: unknown): string | null => (typeof v === "string" ? v : null);

function erreurNom(valeur: string, obligatoire: string, max: number): string | null {
  if (!valeur) return obligatoire;
  if (valeur.length > max) return `${max} caractères au plus.`;
  if (!RE_NOM.test(valeur)) return "Lettres, espaces, apostrophes et traits d’union uniquement.";
  return null;
}

type ResultatChamp = { ok: true; valeur: string | null } | { ok: false; erreur: string };

/** Valide et normalise un champ : espaces nettoyés, téléphone en E.164, adresse vide → `null`. */
function validerChamp(champ: ChampPatient, valeur: unknown, maintenant: Date): ResultatChamp {
  const erreur = (e: string | null, v: string | null): ResultatChamp => (e ? { ok: false, erreur: e } : { ok: true, valeur: v });
  switch (champ) {
    case "nom": {
      const v = nettoyerTexte(texteDe(valeur) ?? "");
      return erreur(erreurNom(v, "Le nom est obligatoire.", NOM_MAX), v);
    }
    case "prenoms": {
      const v = nettoyerTexte(texteDe(valeur) ?? "");
      return erreur(erreurNom(v, "Les prénoms sont obligatoires.", PRENOMS_MAX), v);
    }
    case "sexe": {
      const v = texteDe(valeur);
      return erreur(v && (SEXES as readonly string[]).includes(v) ? null : "Choisissez Femme ou Homme.", v);
    }
    case "dateNaissance": {
      const v = (texteDe(valeur) ?? "").trim();
      return erreur(erreurDateNaissance(v, maintenant), v);
    }
    case "telephone": {
      const v = texteDe(valeur) ?? "";
      const e = phoneError(v);
      return erreur(e, e ? v : toE164(v));
    }
    case "adresse": {
      if (valeur === null || valeur === undefined) return { ok: true, valeur: null };
      const brut = texteDe(valeur);
      if (brut === null) return { ok: false, erreur: "Adresse invalide." };
      const v = nettoyerTexte(brut);
      return erreur(v.length > ADRESSE_MAX ? `${ADRESSE_MAX} caractères au plus.` : null, v || null);
    }
  }
}

/**
 * Valide un dossier patient complet (corps de POST, formulaire).
 * Renvoie les données normalisées (espaces nettoyés, téléphone en E.164, adresse `null` si vide),
 * ou un message par champ en erreur. Plus de 10 chiffres au téléphone : refusé (`phoneError`).
 */
export function validerPatient(
  entree: Partial<Record<ChampPatient, unknown>>,
  maintenant: Date,
): { ok: true; donnees: DonneesPatient } | { ok: false; erreurs: ErreursPatient } {
  const resultat = validerModification(entree, maintenant, CHAMPS_PATIENT);
  return resultat.ok ? { ok: true, donnees: resultat.patch as DonneesPatient } : resultat;
}

/**
 * Valide le corps d'un PATCH : seulement les champs présents (`champs` : tous, pour une création).
 * Renvoie les champs normalisés, ou un message par champ en erreur. Aucun champ présent : patch vide (la route répond 400).
 */
export function validerModification(
  entree: Partial<Record<ChampPatient, unknown>>,
  maintenant: Date,
  champs: readonly ChampPatient[] = CHAMPS_PATIENT.filter((c) => c in entree),
): { ok: true; patch: Partial<DonneesPatient> } | { ok: false; erreurs: ErreursPatient } {
  const erreurs: ErreursPatient = {};
  const patch: Partial<Record<ChampPatient, string | null>> = {};
  for (const champ of champs) {
    const r = validerChamp(champ, entree[champ], maintenant);
    if (r.ok) patch[champ] = r.valeur;
    else erreurs[champ] = r.erreur;
  }
  if (Object.keys(erreurs).length > 0) return { ok: false, erreurs };
  return { ok: true, patch: patch as Partial<DonneesPatient> };
}

/** Données saisies d'un dossier existant (pour comparer ou fusionner un PATCH). */
export function donneesDe(p: Pick<Patient, ChampPatient>): DonneesPatient {
  return { nom: p.nom, prenoms: p.prenoms, sexe: p.sexe, dateNaissance: p.dateNaissance, telephone: p.telephone, adresse: p.adresse ?? null };
}

/* ------------------------------------------------------------------ */
/* Recherche et tri                                                    */
/* ------------------------------------------------------------------ */

/**
 * Le patient correspond-il à la recherche ?
 * - Recherche de chiffres (espaces, « + », « . », « - » tolérés) : suite de chiffres du numéro local (10 chiffres),
 *   l'indicatif 225 retiré s'il est saisi (« +225 07 08 », « 0708 », « 12 34 »).
 * - Sinon, par nom : chaque mot de la recherche commence un mot du nom ou des prénoms, dans n'importe quel ordre,
 *   sans tenir compte des accents ni des majuscules (« kou » → Kouassi, Kouamé ; « aya kou » → Kouassi Aya).
 * - Recherche vide : tous les patients.
 */
export function correspondRecherche(patient: Pick<Patient, "nom" | "prenoms" | "telephone">, recherche: string): boolean {
  const q = recherche.trim();
  if (!q) return true;
  if (/^[\d\s+.-]+$/.test(q)) {
    const chiffres = q.replace(/\D/g, "");
    if (!chiffres) return false;
    const sansIndicatif = q.trim().startsWith("+") || chiffres.length > 10 ? chiffres.replace(/^225/, "") : chiffres;
    if (!sansIndicatif) return false;
    return digitsOnly(patient.telephone).includes(sansIndicatif);
  }
  const mots = normaliserNom(`${patient.nom} ${patient.prenoms}`).split(" ");
  return normaliserNom(q)
    .split(" ")
    .filter(Boolean)
    .every((m) => mots.some((mot) => mot.startsWith(m)));
}

const collation = new Intl.Collator("fr", { sensitivity: "base" });

/** Ordre de la liste : nom, puis prénoms, puis numéro de dossier (alphabétique français). */
export function comparerPatients(a: Pick<Patient, "nom" | "prenoms" | "numeroDossier">, b: Pick<Patient, "nom" | "prenoms" | "numeroDossier">): number {
  return collation.compare(a.nom, b.nom) || collation.compare(a.prenoms, b.prenoms) || a.numeroDossier.localeCompare(b.numeroDossier);
}

/**
 * Repères d'une ligne de la liste :
 * - `dernierRdv` : le RDV commencé avant maintenant le plus récent, hors annulés (honoré, absent ou à renseigner) ;
 * - `prochainRdv` : le RDV planifié à venir le plus proche (début à partir de maintenant).
 */
export function reperesRdv(rdvs: Pick<RendezVous, "id" | "debut" | "statut">[], maintenant: Date): { dernierRdv: RepereRdv | null; prochainRdv: RepereRdv | null } {
  const t = maintenant.getTime();
  let dernier: (typeof rdvs)[number] | null = null;
  let prochain: (typeof rdvs)[number] | null = null;
  for (const r of rdvs) {
    const debut = Date.parse(r.debut);
    if (debut < t) {
      if (r.statut !== "Annule" && (!dernier || debut > Date.parse(dernier.debut))) dernier = r;
    } else if (r.statut === "Planifie" && (!prochain || debut < Date.parse(prochain.debut))) {
      prochain = r;
    }
  }
  const repere = (r: (typeof rdvs)[number] | null): RepereRdv | null => (r ? { rendezVousId: r.id, debut: r.debut, statut: r.statut } : null);
  return { dernierRdv: repere(dernier), prochainRdv: repere(prochain) };
}

/* ------------------------------------------------------------------ */
/* Doublons possibles                                                  */
/* ------------------------------------------------------------------ */

const telephoneComparable = (t: string) => digitsOnly(t);
const identite = (p: Pick<Patient, "nom" | "prenoms" | "dateNaissance">) => `${normaliserNom(p.nom)}|${normaliserNom(p.prenoms)}|${p.dateNaissance}`;

/**
 * Patients existants qui ressemblent au dossier saisi (avertissement, pas refus) :
 * - `telephone` : même numéro ;
 * - `identite` : mêmes nom et prénoms (sans accent, majuscule, apostrophe ni trait d'union) et même date de naissance.
 * `exclureId` : le patient modifié lui-même. Ordre : les deux motifs d'abord, puis l'ordre de la liste.
 */
export function detecterDoublons(
  dossier: Pick<Patient, "nom" | "prenoms" | "dateNaissance" | "telephone">,
  existants: Patient[],
  exclureId?: string,
): DoublonPatient[] {
  const tel = telephoneComparable(dossier.telephone);
  const id = identite(dossier);
  const doublons: DoublonPatient[] = [];
  for (const p of existants) {
    if (p.id === exclureId) continue;
    const motifs: MotifDoublon[] = [];
    if (telephoneComparable(p.telephone) === tel) motifs.push("telephone");
    if (identite(p) === id) motifs.push("identite");
    if (motifs.length > 0) {
      const { numeroDossier, nom, prenoms, sexe, dateNaissance, telephone } = p;
      doublons.push({ id: p.id, numeroDossier, nom, prenoms, sexe, dateNaissance, telephone, motifs });
    }
  }
  return doublons.sort((a, b) => b.motifs.length - a.motifs.length || comparerPatients(a, b));
}

/**
 * Une modification doit-elle passer le contrôle des doublons ? Oui si le téléphone, le nom, les prénoms
 * ou la date de naissance changent (à la normalisation près : « kouassi » → « Kouassi » ne compte pas).
 */
export function doitControlerDoublons(avant: Pick<Patient, "nom" | "prenoms" | "dateNaissance" | "telephone">, apres: Pick<Patient, "nom" | "prenoms" | "dateNaissance" | "telephone">): boolean {
  return telephoneComparable(avant.telephone) !== telephoneComparable(apres.telephone) || identite(avant) !== identite(apres);
}

/** Tous les doublons détectés ont-ils été vus et acceptés ? (un doublon apparu entre-temps redemande confirmation) */
export function doublonsConfirmes(detectes: Pick<DoublonPatient, "id">[], confirmes: readonly string[]): boolean {
  return detectes.every((d) => confirmes.includes(d.id));
}

/**
 * `doublonsConfirmes` d'un corps de requête : absent → liste vide ; tableau d'identifiants (au plus 20) → la liste ;
 * autre chose → `null` (400).
 */
export function lireDoublonsConfirmes(valeur: unknown): string[] | null {
  if (valeur === undefined || valeur === null) return [];
  if (!Array.isArray(valeur) || valeur.length > 20) return null;
  return valeur.every((v) => typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v)) ? (valeur as string[]) : null;
}

/* ------------------------------------------------------------------ */
/* Différences (journal d'audit, « Modifications en cours »)           */
/* ------------------------------------------------------------------ */

/** Valeur d'un champ telle qu'affichée (journal, récapitulatif) : téléphone « +225 07 08 … », date « 14/03/1981 ». */
export function valeurAffichee(champ: ChampPatient, d: DonneesPatient): string | null {
  switch (champ) {
    case "telephone":
      return formatInternational(d.telephone);
    case "dateNaissance":
      return dateSaisie(d.dateNaissance) || d.dateNaissance || null;
    case "adresse":
      return d.adresse || null;
    default:
      return d[champ] || null;
  }
}

/**
 * Champs modifiés (valeurs affichées avant / après) et champs inchangés, dans l'ordre du formulaire.
 * Sans `avant` (création) : chaque champ renseigné apparaît comme un changement depuis `null`.
 */
export function diffPatient(
  avant: DonneesPatient | null,
  apres: DonneesPatient,
): { changements: ChangementChamp[]; inchanges: { libelle: string; valeur: string | null }[] } {
  const changements: ChangementChamp[] = [];
  const inchanges: { libelle: string; valeur: string | null }[] = [];
  for (const champ of CHAMPS_PATIENT) {
    const libelle = CHAMP_PATIENT_LIBELLES[champ];
    const v1 = avant ? valeurAffichee(champ, avant) : null;
    const v2 = valeurAffichee(champ, apres);
    if (v1 === v2) {
      if (avant) inchanges.push({ libelle, valeur: v2 });
    } else {
      changements.push({ champ, libelle, avant: v1, apres: v2 });
    }
  }
  return { changements, inchanges };
}

/**
 * Conflit de version (409) pendant une modification : fusion à trois de la saisie.
 * Un champ resté à sa valeur d'origine prend la valeur enregistrée entre-temps sur l'autre poste ;
 * un champ modifié par l'utilisateur garde sa saisie (elle remplacera l'autre valeur s'il enregistre).
 */
export function fusionnerSurConflit<T extends Record<string, unknown>>(saisie: T, origine: T, aJour: T): T {
  const fusion = { ...saisie };
  for (const cle of Object.keys(saisie) as (keyof T)[]) {
    if (saisie[cle] === origine[cle]) fusion[cle] = aJour[cle];
  }
  return fusion;
}

/** Champs d'un PATCH : ceux dont la valeur diffère du dossier actuel. */
export function champsModifies(avant: DonneesPatient, apres: DonneesPatient): Partial<DonneesPatient> {
  const patch: Partial<DonneesPatient> = {};
  for (const champ of CHAMPS_PATIENT) {
    if (avant[champ] !== apres[champ]) Object.assign(patch, { [champ]: apres[champ] });
  }
  return patch;
}

/* ------------------------------------------------------------------ */
/* Liens                                                               */
/* ------------------------------------------------------------------ */

export const ROUTE_PATIENTS = "/patients";

/** État de l'écran Patients dans l'URL : recherche, page (1 par défaut, omise), patient dont la fiche est ouverte. */
export type EtatPatients = { q?: string | null; page?: number | null; patient?: string | null };

/** « /patients?q=kou&page=2&patient=p-412 » ; paramètres vides ou par défaut omis. */
export function lienPatients({ q, page, patient }: EtatPatients = {}): string {
  const params = new URLSearchParams();
  if (q?.trim()) params.set("q", q);
  if (page && page > 1) params.set("page", String(page));
  if (patient) params.set("patient", patient);
  const requete = params.toString();
  return requete ? `${ROUTE_PATIENTS}?${requete}` : ROUTE_PATIENTS;
}

/** Formulaire de modification : « /patients/modifier?patient=p-412 ». */
export function lienModifierPatient(id: string): string {
  return `${ROUTE_PATIENTS}/modifier?${new URLSearchParams({ patient: id })}`;
}

/** Libellé d'un patient dans le journal : « Kouassi Aya · n° P-00412 ». */
export function libelleAuditPatient(p: Pick<Patient, "nom" | "prenoms" | "numeroDossier">): string {
  return `${p.nom} ${p.prenoms} · n° ${p.numeroDossier}`;
}

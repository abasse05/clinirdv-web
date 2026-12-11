import { lienComptes } from "./comptes";
import { ajouterJours, ecartJours, estJourIso, jourIso } from "./horloge";
import { lienMedecins } from "./medecins";
import { lienPatients } from "./patients";
import { TYPES_AUDIT, type AuditEntry, type TypeAudit } from "./types";

/*
 * Règles pures du journal d'audit, partagées par la route GET /api/audit et l'écran /admin/journal :
 * filtres (utilisateur, type d'action, période), état de l'écran dans l'URL, regroupement par jour,
 * lien vers l'élément concerné. Le journal est en ajout seul : aucune règle de modification ni de suppression.
 * Règles côté API .NET : docs/api/regles-audit.md. Tests : lib/audit.test.ts.
 */

export const ROUTE_JOURNAL = "/admin/journal";

/** Lignes par page de l'écran Journal (la route accepte de 1 à 50). */
export const TAILLE_PAGE_JOURNAL = 20;
export const TAILLE_PAGE_AUDIT_MAX = 50;

/** Une période personnalisée couvre au plus 366 jours, bornes incluses. */
export const PLAGE_AUDIT_MAX_JOURS = 366;

/** Identifiant lisible dans l'URL (même forme que celle acceptée par les routes /api). */
const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function estIdentifiant(valeur: string | null | undefined): valeur is string {
  return typeof valeur === "string" && RE_ID.test(valeur);
}

/* ------------------------------------------------------------------ */
/* Filtres de la route                                                 */
/* ------------------------------------------------------------------ */

/** Filtres de GET /api/audit : `null` = pas de filtre. `du` et `au` (jours ISO, bornes incluses) vont ensemble. */
export type FiltreAudit = { utilisateur: string | null; type: TypeAudit | null; du: string | null; au: string | null };

export const FILTRE_AUDIT_VIDE: FiltreAudit = { utilisateur: null, type: null, du: null, au: null };

export function lireTypeAudit(valeur: string | null | undefined): TypeAudit | null {
  return TYPES_AUDIT.find((t) => t === valeur) ?? null;
}

/**
 * Paramètres `utilisateur`, `type`, `du`, `au` de GET /api/audit → filtre, ou message d'erreur (400).
 * Absents : pas de filtre. `du` et `au` vont ensemble, `du` ≤ `au`, au plus 366 jours.
 */
export function lireFiltresAudit(params: URLSearchParams): { ok: true; filtre: FiltreAudit } | { ok: false; message: string } {
  const utilisateur = params.get("utilisateur");
  if (utilisateur !== null && !estIdentifiant(utilisateur)) return { ok: false, message: "« utilisateur » doit être un identifiant de compte." };

  const typeBrut = params.get("type");
  const type = lireTypeAudit(typeBrut);
  if (typeBrut !== null && !type) return { ok: false, message: `« type » doit valoir ${TYPES_AUDIT.join(", ")}.` };

  const du = params.get("du");
  const au = params.get("au");
  if ((du === null) !== (au === null)) return { ok: false, message: "« du » et « au » vont ensemble." };
  if (du !== null && au !== null) {
    if (!estJourIso(du) || !estJourIso(au)) return { ok: false, message: "« du » et « au » doivent être des dates AAAA-MM-JJ." };
    if (du > au) return { ok: false, message: "« du » doit précéder ou égaler « au »." };
    if (ecartJours(du, au) + 1 > PLAGE_AUDIT_MAX_JOURS) return { ok: false, message: `La période couvre au plus ${PLAGE_AUDIT_MAX_JOURS} jours.` };
  }
  return { ok: true, filtre: { utilisateur, type, du, au } };
}

/** Jour ISO d'une entrée, dans le fuseau de la clinique. */
export function jourEntree(entree: Pick<AuditEntry, "date">): string {
  return jourIso(new Date(entree.date));
}

/**
 * Entrées qui passent le filtre, dans leur ordre. Une entrée sans auteur connu (connexion refusée d'une adresse
 * inconnue) est écartée dès qu'un utilisateur est choisi.
 */
export function filtrerAudit<E extends Pick<AuditEntry, "date" | "type" | "utilisateur">>(entrees: readonly E[], filtre: FiltreAudit): E[] {
  return entrees.filter((e) => {
    if (filtre.utilisateur && e.utilisateur.id !== filtre.utilisateur) return false;
    if (filtre.type && e.type !== filtre.type) return false;
    if (filtre.du && filtre.au) {
      const jour = jourEntree(e);
      if (jour < filtre.du || jour > filtre.au) return false;
    }
    return true;
  });
}

/** Entrées consécutives d'un même jour (liste déjà triée), dans l'ordre : intitulés « Lundi 7 décembre 2026 ». */
export function grouperParJour<E extends Pick<AuditEntry, "date">>(entrees: readonly E[]): { jour: string; entrees: E[] }[] {
  const groupes: { jour: string; entrees: E[] }[] = [];
  for (const e of entrees) {
    const jour = jourEntree(e);
    const dernier = groupes.at(-1);
    if (dernier?.jour === jour) dernier.entrees.push(e);
    else groupes.push({ jour, entrees: [e] });
  }
  return groupes;
}

/* ------------------------------------------------------------------ */
/* État de l'écran (URL)                                               */
/* ------------------------------------------------------------------ */

export const PERIODES_JOURNAL = ["aujourdhui", "7j", "30j", "perso"] as const;
export type PeriodeJournal = (typeof PERIODES_JOURNAL)[number];

/** Période affichée sans `?periode=` dans l'URL (J-Mobile 01 : « 7 derniers jours »). */
export const PERIODE_JOURNAL_DEFAUT: PeriodeJournal = "7j";

export const PERIODE_JOURNAL_LIBELLES: Record<PeriodeJournal, string> = {
  aujourdhui: "Aujourd’hui",
  "7j": "7 derniers jours",
  "30j": "30 derniers jours",
  perso: "Personnalisée",
};

/**
 * État de /admin/journal : `?utilisateur=&type=&periode=&du=&au=&page=&entree=`.
 * `du` et `au` ne servent qu'à la période personnalisée.
 */
export type EtatJournal = {
  utilisateur: string | null;
  type: TypeAudit | null;
  periode: PeriodeJournal;
  du: string | null;
  au: string | null;
  page: number;
  entree: string | null;
};

export const ETAT_JOURNAL_DEFAUT: EtatJournal = {
  utilisateur: null,
  type: null,
  periode: PERIODE_JOURNAL_DEFAUT,
  du: null,
  au: null,
  page: 1,
  entree: null,
};

type ParamsPage = Record<string, string | string[] | undefined>;

const PAGE_MAX = 9999;

/**
 * `searchParams` de la page → état valide. Une valeur invalide est ignorée (valeur par défaut).
 * Période personnalisée : `du` et `au` obligatoires (sinon période par défaut), remis dans l'ordre s'ils sont
 * inversés, plage ramenée à 366 jours depuis `du`.
 */
export function lireEtatJournal(params: ParamsPage): EtatJournal {
  const texte = (nom: string) => {
    const v = params[nom];
    return typeof v === "string" ? v : null;
  };
  const utilisateur = texte("utilisateur");
  const entree = texte("entree");
  const pageBrute = texte("page");
  const page = pageBrute && /^\d{1,4}$/.test(pageBrute) ? Math.min(Math.max(Number(pageBrute), 1), PAGE_MAX) : 1;

  let periode = PERIODES_JOURNAL.find((p) => p === texte("periode")) ?? PERIODE_JOURNAL_DEFAUT;
  let du: string | null = null;
  let au: string | null = null;
  if (periode === "perso") {
    const a = texte("du");
    const b = texte("au");
    if (a && b && estJourIso(a) && estJourIso(b)) {
      [du, au] = a <= b ? [a, b] : [b, a];
      if (ecartJours(du, au) + 1 > PLAGE_AUDIT_MAX_JOURS) au = ajouterJours(du, PLAGE_AUDIT_MAX_JOURS - 1);
    } else {
      periode = PERIODE_JOURNAL_DEFAUT;
    }
  }

  return {
    utilisateur: estIdentifiant(utilisateur) ? utilisateur : null,
    type: lireTypeAudit(texte("type")),
    periode,
    du,
    au,
    page,
    entree: estIdentifiant(entree) ? entree : null,
  };
}

/** Jours couverts (bornes incluses) par la période de l'écran, relativement à `aujourdhui`. */
export function plageJournal(etat: Pick<EtatJournal, "periode" | "du" | "au">, aujourdhui: string): { du: string; au: string } {
  switch (etat.periode) {
    case "aujourdhui":
      return { du: aujourdhui, au: aujourdhui };
    case "30j":
      return { du: ajouterJours(aujourdhui, -29), au: aujourdhui };
    case "perso":
      if (etat.du && etat.au) return { du: etat.du, au: etat.au };
      return { du: ajouterJours(aujourdhui, -6), au: aujourdhui };
    default:
      return { du: ajouterJours(aujourdhui, -6), au: aujourdhui };
  }
}

/** Filtre envoyé à GET /api/audit pour l'état de l'écran. */
export function filtreDeJournal(etat: EtatJournal, aujourdhui: string): FiltreAudit {
  return { utilisateur: etat.utilisateur, type: etat.type, ...plageJournal(etat, aujourdhui) };
}

/** Nombre de filtres différents des valeurs par défaut (pastille du bouton « Filtres », « Effacer les filtres »). */
export function nombreFiltresActifs(etat: Pick<EtatJournal, "utilisateur" | "type" | "periode">): number {
  return Number(!!etat.utilisateur) + Number(!!etat.type) + Number(etat.periode !== PERIODE_JOURNAL_DEFAUT);
}

/**
 * « /admin/journal?utilisateur=u-ya&type=Modification&periode=perso&du=…&au=…&page=2&entree=a-418 » ;
 * valeurs par défaut omises (page 1, période « 7 derniers jours »).
 */
export function lienJournal(etat: Partial<EtatJournal> = {}): string {
  const params = new URLSearchParams();
  if (etat.utilisateur) params.set("utilisateur", etat.utilisateur);
  if (etat.type) params.set("type", etat.type);
  const periode = etat.periode ?? PERIODE_JOURNAL_DEFAUT;
  if (periode === "perso" && etat.du && etat.au) {
    params.set("periode", "perso");
    params.set("du", etat.du);
    params.set("au", etat.au);
  } else if (periode !== PERIODE_JOURNAL_DEFAUT && periode !== "perso") {
    params.set("periode", periode);
  }
  if (etat.page && etat.page > 1) params.set("page", String(etat.page));
  if (etat.entree) params.set("entree", etat.entree);
  const requete = params.toString();
  return requete ? `${ROUTE_JOURNAL}?${requete}` : ROUTE_JOURNAL;
}

/* ------------------------------------------------------------------ */
/* Élément concerné                                                    */
/* ------------------------------------------------------------------ */

/**
 * Lien vers la fiche de l'élément concerné (« Ouvrir la fiche… »), ou `null` : un RDV (sa date n'est pas connue
 * du journal), une session ou un élément sans identifiant n'ont pas de lien.
 */
export function lienEntiteAudit(entite: AuditEntry["entite"]): { href: string; libelle: string } | null {
  if (!entite.id) return null;
  switch (entite.type) {
    case "Patient":
      return { href: lienPatients({ patient: entite.id }), libelle: "Ouvrir la fiche du patient" };
    case "Medecin":
      return { href: lienMedecins({ medecin: entite.id }), libelle: "Ouvrir la fiche du médecin" };
    case "Utilisateur":
      return { href: lienComptes({ compte: entite.id }), libelle: "Ouvrir le compte" };
    default:
      return null;
  }
}

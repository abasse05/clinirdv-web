import { normaliserNom, nettoyerTexte } from "./patients";
import {
  ROLES,
  ROLE_LIBELLES,
  type Compte,
  type Medecin,
  type RaisonProtectionCompte,
  type Role,
} from "./types";

/*
 * Règles pures des comptes utilisateurs, partagées par les routes /api/comptes et l'écran d'administration :
 * validation de la création, e-mail unique (sans tenir compte de la casse), protections (soi-même, dernier Admin
 * actif), rattachement à une fiche médecin, mot de passe temporaire, filtres de la liste.
 * Règles côté API .NET : docs/api/regles-comptes.md. Tests : lib/comptes.test.ts.
 * Un compte n'est jamais supprimé : il est désactivé, puis éventuellement réactivé.
 */

export const NOM_COMPLET_MAX = 120;
export const EMAIL_MAX = 320;
/** Durée de validité d'un mot de passe temporaire (maquette G-Mobile 06 : « expire dans 24 h »). */
export const DUREE_MOT_DE_PASSE_TEMPORAIRE_HEURES = 24;

/** Forme d'une adresse e-mail (contrôle de saisie, pas de vérification d'existence). */
export const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Lettres, espaces, apostrophes, traits d'union et points (« Dr N’Guessan Paul »). */
const RE_NOM_COMPLET = /^[\p{L}\p{M}][\p{L}\p{M} '’.-]*$/u;

export type ChampCompte = "nomComplet" | "email" | "role" | "medecinId";
export type ErreursCompte = Partial<Record<ChampCompte, string>>;

/** E-mail comparable : espaces retirés, minuscules (unicité sans tenir compte de la casse). */
export function normaliserEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Un autre compte (hors `saufId`) utilise-t-il déjà cette adresse ? */
export function emailPris(email: string, comptes: readonly Pick<Compte, "id" | "email">[], saufId?: string): boolean {
  const cle = normaliserEmail(email);
  return comptes.some((c) => c.id !== saufId && normaliserEmail(c.email) === cle);
}

/**
 * Corps de POST /api/comptes → { nomComplet, email normalisé, role, medecinId } ou erreurs par champ.
 * `medecinId` est obligatoire pour le rôle Médecin et interdit pour les autres (contrôle de la fiche : `refusRattachement`).
 */
export function validerCompte(
  corps: Record<string, unknown>,
): { ok: true; donnees: { nomComplet: string; email: string; role: Role; medecinId: string | null } } | { ok: false; erreurs: ErreursCompte } {
  const erreurs: ErreursCompte = {};
  const nomComplet = typeof corps.nomComplet === "string" ? nettoyerTexte(corps.nomComplet) : "";
  if (!nomComplet) erreurs.nomComplet = "Le nom et les prénoms sont obligatoires.";
  else if (nomComplet.length > NOM_COMPLET_MAX) erreurs.nomComplet = `${NOM_COMPLET_MAX} caractères au plus.`;
  else if (!RE_NOM_COMPLET.test(nomComplet)) erreurs.nomComplet = "Lettres, espaces, apostrophes et traits d’union uniquement.";

  const email = typeof corps.email === "string" ? normaliserEmail(corps.email) : "";
  if (!email) erreurs.email = "L’adresse e-mail est obligatoire.";
  else if (email.length > EMAIL_MAX || !RE_EMAIL.test(email)) erreurs.email = "Adresse e-mail invalide, par exemple prenom.nom@lespalmiers.ci.";

  const role = corps.role;
  const roleValide = typeof role === "string" && (ROLES as readonly string[]).includes(role);
  if (!roleValide) erreurs.role = "Choisissez un rôle.";

  const medecinId = typeof corps.medecinId === "string" && corps.medecinId ? corps.medecinId : null;
  if (corps.medecinId !== undefined && corps.medecinId !== null && typeof corps.medecinId !== "string") erreurs.medecinId = "Fiche médecin invalide.";
  else if (roleValide && role === "Medecin" && !medecinId) erreurs.medecinId = "Choisissez la fiche médecin à rattacher.";
  else if (roleValide && role !== "Medecin" && medecinId) erreurs.medecinId = "Seul un compte Médecin se rattache à une fiche médecin.";

  if (Object.keys(erreurs).length) return { ok: false, erreurs };
  return { ok: true, donnees: { nomComplet, email, role: role as Role, medecinId } };
}

/* ------------------------------------------------------------------ */
/* Rattachement à une fiche médecin                                    */
/* ------------------------------------------------------------------ */

/** Fiches sans compte (ou rattachées à `compteId`), triées par nom : celles qu'un compte Médecin peut prendre. */
export function fichesRattachables<M extends Pick<Medecin, "id" | "nom" | "prenoms" | "utilisateurId">>(medecins: readonly M[], compteId?: string): M[] {
  return medecins
    .filter((m) => !m.utilisateurId || m.utilisateurId === compteId)
    .sort((a, b) => normaliserNom(`${a.nom} ${a.prenoms}`).localeCompare(normaliserNom(`${b.nom} ${b.prenoms}`)));
}

/**
 * Rattachement demandé pour un compte (`compteId` absent à la création) : message d'erreur, ou `null`.
 * Rôle Médecin : une fiche existante, sans compte ou déjà rattachée à ce compte. Autre rôle : aucune fiche.
 */
export function refusRattachement(
  role: Role,
  medecinId: string | null,
  medecins: readonly Pick<Medecin, "id" | "utilisateurId">[],
  compteId?: string,
): string | null {
  if (role !== "Medecin") return medecinId ? "Seul un compte Médecin se rattache à une fiche médecin." : null;
  if (!medecinId) return "Choisissez la fiche médecin à rattacher.";
  const fiche = medecins.find((m) => m.id === medecinId);
  if (!fiche) return "Cette fiche médecin n’existe pas.";
  if (fiche.utilisateurId && fiche.utilisateurId !== compteId) return "Cette fiche médecin est déjà rattachée à un autre compte.";
  return null;
}

/* ------------------------------------------------------------------ */
/* Protections                                                         */
/* ------------------------------------------------------------------ */

export type ActionCompte = { type: "role"; role: Role } | { type: "actif"; actif: boolean } | { type: "reinitialisation" };

export const MESSAGES_PROTECTION: Record<RaisonProtectionCompte, string> = {
  "soi-meme-desactivation": "Vous ne pouvez pas désactiver votre propre compte.",
  "soi-meme-role": "Vous ne pouvez pas retirer votre propre rôle Admin.",
  "soi-meme-reinitialisation": "Vous ne pouvez pas réinitialiser votre propre mot de passe ici.",
  "dernier-admin": "Il doit toujours rester au moins un compte Admin actif.",
};

/**
 * L'action est-elle refusée pour protéger les comptes ? Renvoie la raison, ou `null`.
 * Priorité : les règles « soi-même » passent avant « dernier Admin » (un Admin seul qui se désactive lit
 * « votre propre compte »). La réactivation n'est jamais refusée ; un changement de rôle vers Admin non plus.
 */
export function refusProtectionCompte(
  acteurId: string,
  cible: Pick<Compte, "id" | "role" | "actif">,
  action: ActionCompte,
  comptes: readonly Pick<Compte, "id" | "role" | "actif">[],
): RaisonProtectionCompte | null {
  const soiMeme = cible.id === acteurId;
  if (action.type === "reinitialisation") return soiMeme ? "soi-meme-reinitialisation" : null;

  const retireUnAdminActif =
    cible.role === "Admin" && cible.actif && (action.type === "actif" ? !action.actif : action.role !== "Admin");
  if (!retireUnAdminActif) return null;
  if (soiMeme) return action.type === "actif" ? "soi-meme-desactivation" : "soi-meme-role";
  const autresAdminsActifs = comptes.filter((c) => c.id !== cible.id && c.role === "Admin" && c.actif).length;
  return autresAdminsActifs === 0 ? "dernier-admin" : null;
}

/* ------------------------------------------------------------------ */
/* Mot de passe temporaire                                             */
/* ------------------------------------------------------------------ */

/** Mots du mot de passe temporaire (arbres et fruits de Côte d’Ivoire), lisibles et faciles à dicter. */
const MOTS_TEMPORAIRES = [
  "Baobab", "Iroko", "Acajou", "Fromager", "Karite", "Palmier", "Teck", "Niangon",
  "Samba", "Tiama", "Kapokier", "Manguier", "Avocatier", "Cocotier", "Bananier", "Ebene",
] as const;

/**
 * Mot de passe temporaire « Baobab-4827 » : un mot et quatre chiffres, tirés par `aleatoire(n)` (entier dans [0, n[).
 * Le serveur passe un tirage cryptographique (`crypto.randomInt`) ; les tests, un tirage fixé.
 */
export function genererMotDePasseTemporaire(aleatoire: (n: number) => number): string {
  const mot = MOTS_TEMPORAIRES[aleatoire(MOTS_TEMPORAIRES.length)];
  const chiffres = String(aleatoire(9000) + 1000);
  return `${mot}-${chiffres}`;
}

/* ------------------------------------------------------------------ */
/* Liste : filtres, tri, libellés                                      */
/* ------------------------------------------------------------------ */

export const FILTRES_COMPTES = ["tous", "Admin", "Secretaire", "Medecin", "desactives"] as const;
export type FiltreComptes = (typeof FILTRES_COMPTES)[number];

export const FILTRE_COMPTES_LIBELLES: Record<FiltreComptes, string> = {
  tous: "Tous",
  Admin: "Admin",
  Secretaire: "Secrétaires",
  Medecin: "Médecins",
  desactives: "Désactivés",
};

/** Libellé court d'un rôle dans une liste (« Admin » plutôt qu'« Administrateur », comme les maquettes G-*). */
export const ROLE_COURT: Record<Role, string> = { Admin: "Admin", Secretaire: ROLE_LIBELLES.Secretaire, Medecin: ROLE_LIBELLES.Medecin };

/** Ce que chaque rôle peut faire (cartes de choix du rôle, maquette G-Mobile 04). */
export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  Secretaire: "Patients et RDV de tous les médecins",
  Medecin: "Son agenda et ses patients uniquement",
  Admin: "Accès complet, comptes et journal",
};

export function lireFiltreComptes(valeur: string | null | undefined): FiltreComptes {
  return (FILTRES_COMPTES as readonly string[]).includes(valeur ?? "") ? (valeur as FiltreComptes) : "tous";
}

/** Filtre de la liste : « Tous », comptes actifs d'un rôle, ou comptes désactivés. */
export function filtrerComptes<C extends Pick<Compte, "role" | "actif">>(comptes: readonly C[], filtre: FiltreComptes): C[] {
  if (filtre === "tous") return [...comptes];
  if (filtre === "desactives") return comptes.filter((c) => !c.actif);
  return comptes.filter((c) => c.actif && c.role === filtre);
}

/** Nombre de comptes par filtre (puces « Tous · 12 », « Admin · 1 »…). */
export function compterFiltres(comptes: readonly Pick<Compte, "role" | "actif">[]): Record<FiltreComptes, number> {
  return Object.fromEntries(FILTRES_COMPTES.map((f) => [f, filtrerComptes(comptes, f).length])) as Record<FiltreComptes, number>;
}

const ORDRE_ROLES: Record<Role, number> = { Admin: 0, Secretaire: 1, Medecin: 2 };

/** Tri de la liste : actifs d'abord, puis Admin, Secrétaires, Médecins, puis nom (sans « Dr »). */
export function comparerComptes(a: Pick<Compte, "role" | "actif" | "nomComplet">, b: Pick<Compte, "role" | "actif" | "nomComplet">): number {
  const cle = (c: Pick<Compte, "nomComplet">) => normaliserNom(c.nomComplet.replace(/^Dr\.?\s+/i, ""));
  return Number(b.actif) - Number(a.actif) || ORDRE_ROLES[a.role] - ORDRE_ROLES[b.role] || cle(a).localeCompare(cle(b));
}

/* ------------------------------------------------------------------ */
/* Liens                                                               */
/* ------------------------------------------------------------------ */

export const ROUTE_ADMIN_COMPTES = "/admin/comptes";

export type EtatComptes = { filtre?: FiltreComptes | null; compte?: string | null; nouveau?: boolean; medecin?: string | null };

/** « /admin/comptes?filtre=Medecin&compte=u-km », « /admin/comptes?nouveau=1&medecin=m-kd » (défauts omis). */
export function lienComptes({ filtre, compte, nouveau, medecin }: EtatComptes = {}): string {
  const params = new URLSearchParams();
  if (filtre && filtre !== "tous") params.set("filtre", filtre);
  if (nouveau) {
    params.set("nouveau", "1");
    if (medecin) params.set("medecin", medecin);
  } else if (compte) params.set("compte", compte);
  const requete = params.toString();
  return requete ? `${ROUTE_ADMIN_COMPTES}?${requete}` : ROUTE_ADMIN_COMPTES;
}

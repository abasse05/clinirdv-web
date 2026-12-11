import type { IconName } from "@/components/icons/Icon";
import { ROLES, type Role } from "./types";

export type NavItem = {
  href: string;
  /** Libellé complet (barre latérale). */
  label: string;
  /** Libellé court (barre d'onglets mobile). */
  short: string;
  icon: IconName;
  /** Autres sections où l'entrée est active (onglet « Gestion » : médecins et comptes). */
  actifSur?: string[];
};

/** Compte de l’utilisateur connecté (infos, thème, mot de passe, déconnexion), pour tous les rôles. */
export const ROUTE_COMPTE = "/compte";

/**
 * Navigation par rôle. La même source alimente la barre latérale (ordinateur)
 * et la barre d'onglets (mobile, 4 entrées maximum).
 * Rappel : l'API doit AUSSI refuser (403) ce que le rôle ne peut pas voir.
 */
export const NAVIGATION: Record<Role, { sidebar: NavItem[]; tabs: NavItem[] }> = {
  Secretaire: {
    sidebar: [
      { href: "/", label: "Tableau de bord", short: "Accueil", icon: "home" },
      { href: "/agenda", label: "Agenda", short: "Agenda", icon: "calendar" },
      { href: "/patients", label: "Patients", short: "Patients", icon: "users" },
      { href: "/rendez-vous/nouveau", label: "Nouveau rendez-vous", short: "Nouveau", icon: "plus" },
    ],
    tabs: [
      { href: "/", label: "Tableau de bord", short: "Accueil", icon: "home" },
      { href: "/agenda", label: "Agenda", short: "Agenda", icon: "calendar" },
      { href: "/patients", label: "Patients", short: "Patients", icon: "users" },
      { href: ROUTE_COMPTE, label: "Compte", short: "Compte", icon: "user" },
    ],
  },
  Medecin: {
    sidebar: [
      { href: "/", label: "Ma journée", short: "Ma journée", icon: "home" },
      { href: "/agenda", label: "Mon agenda", short: "Agenda", icon: "calendar" },
      { href: "/patients", label: "Mes patients", short: "Patients", icon: "users" },
    ],
    tabs: [
      { href: "/", label: "Ma journée", short: "Ma journée", icon: "home" },
      { href: "/agenda", label: "Mon agenda", short: "Agenda", icon: "calendar" },
      { href: "/patients", label: "Mes patients", short: "Mes patients", icon: "users" },
      { href: ROUTE_COMPTE, label: "Compte", short: "Compte", icon: "user" },
    ],
  },
  Admin: {
    sidebar: [
      { href: "/", label: "Tableau de bord", short: "Accueil", icon: "home" },
      { href: "/agenda", label: "Agenda", short: "Agenda", icon: "calendar" },
      { href: "/patients", label: "Patients", short: "Patients", icon: "users" },
      { href: "/rendez-vous/nouveau", label: "Nouveau rendez-vous", short: "Nouveau", icon: "plus" },
      { href: "/admin/medecins", label: "Médecins", short: "Médecins", icon: "stethoscope" },
      { href: "/admin/comptes", label: "Comptes", short: "Comptes", icon: "key" },
      { href: "/admin/journal", label: "Journal d’audit", short: "Journal", icon: "journal" },
    ],
    tabs: [
      { href: "/", label: "Tableau de bord", short: "Accueil", icon: "home" },
      { href: "/agenda", label: "Agenda", short: "Agenda", icon: "calendar" },
      { href: "/admin/medecins", label: "Gestion", short: "Gestion", icon: "settings", actifSur: ["/admin/comptes"] },
      { href: "/admin/journal", label: "Journal d’audit", short: "Journal", icon: "journal" },
    ],
  },
};

/** Vrai si le chemin courant correspond à l'entrée (correspondance exacte pour "/"). */
export function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Entrée active : son lien, ou une des sections de `actifSur`. */
export function entreeActive(pathname: string, item: Pick<NavItem, "href" | "actifSur">): boolean {
  return isActive(pathname, item.href) || (item.actifSur ?? []).some((h) => isActive(pathname, h));
}

/* ------------------------------------------------------------------ */
/* Routes et droits d'accès                                            */
/* ------------------------------------------------------------------ */

export const ROUTE_ACCUEIL = "/";
export const ROUTE_CONNEXION = "/connexion";
export const ROUTE_ACCES_REFUSE = "/acces-refuse";
/**
 * Choix du mot de passe après une connexion avec un mot de passe temporaire (planche E-Etats).
 * Tant qu'il n'est pas changé, le proxy y renvoie toute page, et les routes /api répondent 403
 * `mot-de-passe-a-changer` (sauf changement de mot de passe, session et déconnexion).
 */
export const ROUTE_NOUVEAU_MOT_DE_PASSE = "/nouveau-mot-de-passe";
/** Formulaires de dossier patient (PF-Bureau, P-Mobile 04) : secrétariat et Admin. La fiche reste `/patients?patient=`. */
export const ROUTE_PATIENT_NOUVEAU = "/patients/nouveau";
export const ROUTE_PATIENT_MODIFIER = "/patients/modifier";

/**
 * Rôles autorisés par préfixe de route (le préfixe le plus long l'emporte ; "/" est exact).
 * Sert au proxy et aux layouts pour rediriger tôt : c'est de l'ergonomie, pas de la sécurité.
 * L'API .NET reste seule juge (403).
 */
export const ACCES: readonly { prefixe: string; roles: readonly Role[] }[] = [
  { prefixe: "/", roles: ROLES },
  { prefixe: "/agenda", roles: ROLES },
  { prefixe: "/patients", roles: ROLES },
  { prefixe: ROUTE_COMPTE, roles: ROLES },
  { prefixe: ROUTE_ACCES_REFUSE, roles: ROLES },
  { prefixe: ROUTE_NOUVEAU_MOT_DE_PASSE, roles: ROLES },
  { prefixe: ROUTE_PATIENT_NOUVEAU, roles: ["Secretaire", "Admin"] },
  { prefixe: ROUTE_PATIENT_MODIFIER, roles: ["Secretaire", "Admin"] },
  { prefixe: "/rendez-vous/nouveau", roles: ["Secretaire", "Admin"] },
  { prefixe: "/admin", roles: ["Admin"] },
];

/**
 * Le rôle peut-il ouvrir ce chemin ?
 * `null` : route absente de la table (laissée à Next.js, qui répondra 404 si elle n'existe pas).
 */
export function roleAutorise(chemin: string, role: Role): boolean | null {
  let regle: (typeof ACCES)[number] | undefined;
  for (const r of ACCES) {
    if (isActive(chemin, r.prefixe) && (!regle || r.prefixe.length > regle.prefixe.length)) regle = r;
  }
  return regle ? regle.roles.includes(role) : null;
}

/**
 * Valide un chemin de retour après connexion (paramètre `?retour=`).
 * N'accepte qu'un chemin interne : commence par un seul "/", sans "\\", sans caractère de contrôle,
 * et ne renvoie pas vers /connexion. Renvoie `null` sinon (pas de redirection ouverte).
 */
export function cheminRetourSur(valeur: string | null | undefined): string | null {
  if (!valeur || valeur.length > 2048) return null;
  if (!valeur.startsWith("/") || valeur.startsWith("//")) return null;
  if (/[\\\u0000-\u001f\u007f]/.test(valeur)) return null;
  let url: URL;
  try {
    url = new URL(valeur, "http://interne.invalid");
  } catch {
    return null;
  }
  if (url.origin !== "http://interne.invalid") return null;
  if (isActive(url.pathname, ROUTE_CONNEXION)) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Paramètres de la page de connexion. */
export const PARAM_RETOUR = "retour";
export const PARAM_EXPIREE = "expiree";

/**
 * URL de la page de connexion.
 * - `retour` : page à rouvrir après connexion, filtrée par `cheminRetourSur` (omise si c'est l'accueil) ;
 * - `expiree` : la session existait mais a expiré ou est invalide → `expiree=1`, qui affiche l'info
 *   « Votre session a expiré ». Jamais posé quand l'utilisateur n'avait simplement pas de session.
 */
export function cheminConnexion(retour: string | null | undefined, expiree: boolean): string {
  const params = new URLSearchParams();
  const chemin = cheminRetourSur(retour);
  if (chemin && chemin !== ROUTE_ACCUEIL) params.set(PARAM_RETOUR, chemin);
  if (expiree) params.set(PARAM_EXPIREE, "1");
  const requete = params.toString();
  return requete ? `${ROUTE_CONNEXION}?${requete}` : ROUTE_CONNEXION;
}

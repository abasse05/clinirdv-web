import type { IconName } from "@/components/icons/Icon";
import type { Role } from "./types";

export type NavItem = {
  href: string;
  /** Libellé complet (barre latérale). */
  label: string;
  /** Libellé court (barre d'onglets mobile). */
  short: string;
  icon: IconName;
};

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
      { href: "/compte", label: "Compte", short: "Compte", icon: "user" },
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
      { href: "/patients", label: "Mes patients", short: "Patients", icon: "users" },
      { href: "/compte", label: "Compte", short: "Compte", icon: "user" },
    ],
  },
  Admin: {
    sidebar: [
      { href: "/", label: "Tableau de bord", short: "Accueil", icon: "home" },
      { href: "/agenda", label: "Agenda", short: "Agenda", icon: "calendar" },
      { href: "/patients", label: "Patients", short: "Patients", icon: "users" },
      { href: "/admin/medecins", label: "Médecins", short: "Médecins", icon: "stethoscope" },
      { href: "/admin/comptes", label: "Comptes", short: "Comptes", icon: "key" },
      { href: "/admin/journal", label: "Journal d’audit", short: "Journal", icon: "journal" },
    ],
    tabs: [
      { href: "/", label: "Tableau de bord", short: "Accueil", icon: "home" },
      { href: "/agenda", label: "Agenda", short: "Agenda", icon: "calendar" },
      { href: "/admin/medecins", label: "Gestion", short: "Gestion", icon: "settings" },
      { href: "/admin/journal", label: "Journal d’audit", short: "Journal", icon: "journal" },
    ],
  },
};

/** Vrai si le chemin courant correspond à l'entrée (correspondance exacte pour "/"). */
export function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

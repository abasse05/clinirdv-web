import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/icons/Icon";
import { cn } from "@/lib/cn";
import { ROUTE_ADMIN_COMPTES } from "@/lib/comptes";
import { ROUTE_ADMIN_MEDECINS } from "@/lib/medecins";

/*
 * Blocs communs aux écrans de gestion (G-Mobile, G-Bureau-Medecins, G-Bureau-Comptes) : en-tête mobile
 * « Gestion » avec la bascule Médecins | Comptes, pastille de statut. Propres à ces écrans, pas des composants du kit.
 */

const ONGLETS = [
  { href: ROUTE_ADMIN_MEDECINS, libelle: "Médecins" },
  { href: ROUTE_ADMIN_COMPTES, libelle: "Comptes" },
] as const;

/**
 * En-tête mobile « Gestion » (G-Mobile 01 et 03) : titre, action à droite, bascule Médecins | Comptes.
 * La bascule change de page : ce sont des liens (`aria-current`), habillés comme `Segmented` (44 px de haut).
 */
export function EnteteGestion({ actif, action }: { actif: (typeof ONGLETS)[number]["href"]; action?: ReactNode }) {
  return (
    <header className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-titre text-titre-ecran font-extrabold tracking-tight">Gestion</h1>
        {action}
      </div>
      <nav aria-label="Gestion" className="grid grid-cols-2 rounded-2xl bg-lin p-1">
        {ONGLETS.map((o) => {
          const courant = o.href === actif;
          return (
            <Link
              key={o.href}
              href={o.href}
              aria-current={courant ? "page" : undefined}
              className={cn(
                "flex h-11 items-center justify-center rounded-xl px-4 text-corps font-bold transition-colors",
                courant ? "bg-structure text-sur-structure" : "text-encre hover:bg-fond/60",
              )}
            >
              {o.libelle}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}

/**
 * Statut d'une fiche ou d'un compte : couleur + icône + libellé (« Actif », « Inactif », « Désactivé »).
 * Mêmes jetons que les statuts de RDV « Honoré » et « Absent ».
 */
export function PastilleStatut({ actif, inactif = "Inactif", className }: { actif: boolean; inactif?: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-detail font-bold",
        actif ? "bg-honore-bg text-honore-fg" : "bg-absent-bg text-absent-fg",
        className,
      )}
    >
      <Icon name={actif ? "check" : "slash"} size={14} strokeWidth={2.4} />
      {actif ? "Actif" : inactif}
    </span>
  );
}

/** Fond d'une ligne de liste (comme `LignePatient`) : surface à filet, ou accent pâle cerclé si sélectionnée. */
export const fondLigne = (selected: boolean) =>
  selected ? "bg-accent-pale shadow-[0_0_0_2px_var(--action)]" : "bg-surface shadow-[inset_0_0_0_1px_var(--filet)] hover:bg-lin/50";

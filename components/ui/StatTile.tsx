import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type StatTileTon = "structure" | "surface" | "accent-pale" | "danger-pale" | "voile";

/** Fond et texte de chaque ton ; `libelle` : couleur propre du libellé, s'il en a une. */
const TONS: Record<StatTileTon, { tuile: string; libelle?: string }> = {
  structure: { tuile: "bg-structure text-sur-structure" },
  surface: { tuile: "bg-surface text-encre shadow-[inset_0_0_0_1px_var(--filet)]", libelle: "text-texte-2" },
  "accent-pale": { tuile: "bg-accent-pale text-encre", libelle: "text-accent-pale-texte" },
  "danger-pale": { tuile: "bg-danger-pale text-danger", libelle: "text-danger-texte" },
  /** Uniquement posée sur un fond `structure` (en-tête mobile) : voile à 10 %, contraste AA vérifié. */
  voile: { tuile: "bg-voile text-sur-structure" },
};

const TAILLES = {
  // M-Bureau : chiffre de 40 px au-dessus du libellé, rayon 24.
  md: { tuile: "rounded-bloc p-[18px]", valeur: "text-[40px]", libelle: "mt-1 text-sm" },
  // En-tête de M-Mobile : petite tuile centrée, rayon 16.
  sm: { tuile: "rounded-2xl px-1 py-2 text-center", valeur: "text-2xl", libelle: "text-xs" },
} as const;

/**
 * Tuile d'indicateur : un chiffre et son libellé (« 2 honorés », « 6 restants »).
 * - `ton` : "structure", "surface", "accent-pale", "danger-pale", ou "voile" (sur fond structure seulement) ;
 * - `taille` : "md" (défaut, tableau de bord ordinateur) ou "sm" (en-tête mobile).
 * Chiffre et libellé forment un seul texte pour les lecteurs d'écran.
 */
export function StatTile({
  valeur,
  libelle,
  ton = "surface",
  taille = "md",
  className,
}: {
  valeur: ReactNode;
  libelle: string;
  ton?: StatTileTon;
  taille?: keyof typeof TAILLES;
  className?: string;
}) {
  const t = TONS[ton];
  const s = TAILLES[taille];
  return (
    <p className={cn("flex flex-col", s.tuile, t.tuile, className)}>
      <span className={cn("font-titre font-extrabold leading-none", s.valeur)}>{valeur}</span>
      <span className={cn("font-semibold", s.libelle, t.libelle)}>
        <span className="sr-only"> </span>
        {libelle}
      </span>
    </p>
  );
}

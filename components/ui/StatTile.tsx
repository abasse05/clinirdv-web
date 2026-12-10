import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type StatTileTon = "structure" | "surface" | "accent-pale" | "danger-pale" | "voile";

/**
 * Couleurs de chaque ton :
 * - `tuile` : fond et texte (chiffre) ;
 * - `libelle` : libellé sous le chiffre (tailles sm, md), s'il a sa propre couleur ;
 * - `libelleHaut` et `detail` : libellé au-dessus du chiffre et ligne de détail (tailles lg, xl) ;
 * - `complement` : texte sur la ligne du chiffre (variation « +13 % vs semaine 49 »).
 */
const TONS: Record<StatTileTon, { tuile: string; libelle?: string; libelleHaut: string; detail: string; complement: string }> = {
  structure: {
    tuile: "bg-structure text-sur-structure",
    libelleHaut: "text-structure-texte-2",
    detail: "text-structure-texte-2",
    complement: "text-accent-pale",
  },
  surface: {
    tuile: "bg-surface text-encre shadow-[inset_0_0_0_1px_var(--filet)]",
    libelle: "text-texte-2",
    libelleHaut: "text-texte-2",
    detail: "text-texte-2",
    complement: "text-texte-2",
  },
  "accent-pale": {
    tuile: "bg-accent-pale text-encre",
    libelle: "text-accent-pale-texte",
    libelleHaut: "text-accent-pale-texte",
    detail: "text-accent-pale-texte",
    complement: "text-accent-pale-texte",
  },
  "danger-pale": {
    tuile: "bg-danger-pale text-danger",
    libelle: "text-danger-texte",
    libelleHaut: "text-danger",
    detail: "text-danger-texte",
    complement: "text-danger-texte",
  },
  /** Uniquement posée sur un fond `structure` (en-tête mobile) : voile à 10 %, contraste AA vérifié. */
  voile: {
    tuile: "bg-voile text-sur-structure",
    libelleHaut: "text-structure-texte-2",
    detail: "text-structure-texte-2",
    complement: "text-accent-pale",
  },
};

/** `haut` : le libellé passe au-dessus du chiffre (vue d'ensemble Admin). */
const TAILLES = {
  // M-Bureau : chiffre de 40 px au-dessus du libellé (jeton chiffre-tuile, 42), rayon 24.
  md: { tuile: "rounded-bloc p-[18px]", valeur: "text-chiffre-tuile leading-none", libelle: "mt-1 text-detail", detail: "text-detail", haut: false },
  // En-tête de M-Mobile : petite tuile centrée, rayon 16.
  sm: { tuile: "rounded-2xl px-1 py-2 text-center", valeur: "text-titre-section leading-none", libelle: "text-mini", detail: "text-mini", haut: false },
  // AD-Bureau (rayon 28, chiffre 48 px : jeton chiffre-grand, interligne 52 px conservé) ; M-Mobile 05 sous 1024 px (rayon 22 → bloc, chiffre 30 px → jeton chiffre, 32).
  lg: {
    tuile: "rounded-bloc p-3.5 lg:rounded-panneau lg:px-6 lg:py-[22px]",
    valeur: "text-chiffre lg:text-chiffre-grand lg:leading-13",
    libelle: "text-detail",
    detail: "text-detail",
    haut: true,
  },
  // Tuile principale : chiffre de 64 px (AD-Bureau, chiffre-geant), 44 px sous 1024 px (M-Mobile 05, rayon 24 ; chiffre-tuile, 42).
  xl: {
    tuile: "rounded-bloc px-[18px] py-4 lg:rounded-panneau lg:px-6 lg:py-[22px]",
    valeur: "text-chiffre-tuile leading-none lg:text-chiffre-geant",
    libelle: "text-detail",
    detail: "text-detail",
    haut: true,
  },
} as const;

/**
 * Tuile d'indicateur : un chiffre et son libellé (« 2 honorés », « Taux d’annulation 13,0 % »).
 * - `ton` : "structure", "surface", "accent-pale", "danger-pale", ou "voile" (sur fond structure seulement) ;
 * - `taille` : "sm" (en-tête mobile) et "md" (défaut, M-Bureau), chiffre puis libellé ;
 *   "lg" et "xl" (vue d'ensemble Admin), libellé puis chiffre, tailles adaptées sous et au-dessus de 1024 px ;
 * - `complement` : sur la ligne du chiffre, à sa droite (« +13 % vs semaine 49 ») ;
 * - `detail` : ligne sous le chiffre (« Objectif : sous 10 % »).
 * L'ensemble forme un seul texte pour les lecteurs d'écran, dans l'ordre affiché.
 */
export function StatTile({
  valeur,
  libelle,
  ton = "surface",
  taille = "md",
  complement,
  detail,
  className,
}: {
  valeur: ReactNode;
  libelle: string;
  ton?: StatTileTon;
  taille?: keyof typeof TAILLES;
  complement?: ReactNode;
  detail?: ReactNode;
  className?: string;
}) {
  const t = TONS[ton];
  const s = TAILLES[taille];
  const chiffre = <span className={cn("font-titre font-extrabold", s.valeur)}>{valeur}</span>;
  const ligneChiffre = complement ? (
    <span className="flex flex-wrap items-baseline gap-x-3">
      {chiffre}
      <span className={cn("text-detail font-bold", t.complement)}>
        <span className="sr-only"> </span>
        {complement}
      </span>
    </span>
  ) : (
    chiffre
  );
  const ligneDetail = detail && (
    <span className={cn(s.detail, t.detail)}>
      <span className="sr-only"> </span>
      {detail}
    </span>
  );

  if (s.haut) {
    return (
      <p className={cn("flex flex-col", s.tuile, t.tuile, className)}>
        <span className={cn("font-semibold", s.libelle, t.libelleHaut)}>{libelle}</span>
        <span className="sr-only"> </span>
        {ligneChiffre}
        {ligneDetail}
      </p>
    );
  }
  return (
    <p className={cn("flex flex-col", s.tuile, t.tuile, className)}>
      {ligneChiffre}
      <span className={cn("font-semibold", s.libelle, t.libelle)}>
        <span className="sr-only"> </span>
        {libelle}
      </span>
      {ligneDetail}
    </p>
  );
}

import { cn } from "@/lib/cn";
import { STATUT_LIBELLES, type StatutRdv } from "@/lib/types";
import { Icon, type IconName } from "@/components/icons/Icon";

/**
 * Chaque statut est porté par trois signaux : couleur, icône ET libellé.
 * Ne jamais afficher un statut par la couleur seule.
 */
export const STATUT_META: Record<StatutRdv, { label: string; icon: IconName; classes: string }> = {
  Planifie: { label: STATUT_LIBELLES.Planifie, icon: "clock", classes: "bg-planifie-bg text-planifie-fg" },
  Honore: { label: STATUT_LIBELLES.Honore, icon: "check", classes: "bg-honore-bg text-honore-fg" },
  Annule: { label: STATUT_LIBELLES.Annule, icon: "close", classes: "bg-annule-bg text-annule-fg" },
  Absent: { label: STATUT_LIBELLES.Absent, icon: "slash", classes: "bg-absent-bg text-absent-fg" },
};

type StatusBadgeProps = {
  statut: StatutRdv;
  size?: "sm" | "md";
  className?: string;
};

export function StatusBadge({ statut, size = "sm", className }: StatusBadgeProps) {
  const meta = STATUT_META[statut];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full font-bold",
        size === "sm" ? "h-[26px] px-2.5 text-mini" : "h-[30px] px-3 text-detail",
        meta.classes,
        className,
      )}
    >
      <Icon name={meta.icon} size={size === "sm" ? 12 : 14} strokeWidth={2.8} />
      {meta.label}
    </span>
  );
}

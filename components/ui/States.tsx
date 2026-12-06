import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "@/components/icons/Icon";
import { TrianglesVides } from "@/components/brand/Motif";

type EmptyStateProps = {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
};

/** État vide : « Aucun rendez-vous aujourd'hui », « Aucun patient trouvé »… */
export function EmptyState({ title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center gap-3 px-4 py-10 text-center", className)}>
      <TrianglesVides />
      <h2 className="font-titre text-[22px] font-bold text-encre">{title}</h2>
      {description && <p className="max-w-sm text-[15px] leading-relaxed text-texte-2">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

type ErrorStateProps = {
  title: ReactNode;
  description?: ReactNode;
  /** Code technique affiché discrètement, utile au support. */
  code?: string;
  icon?: IconName;
  action?: ReactNode;
  className?: string;
};

/** Erreur de chargement, accès refusé, session expirée… */
export function ErrorState({ title, description, code, icon = "alert", action, className }: ErrorStateProps) {
  return (
    <div role="alert" className={cn("flex flex-col items-start gap-2.5", className)}>
      <span className="flex size-[46px] items-center justify-center rounded-2xl bg-danger-pale text-danger">
        <Icon name={icon} size={22} strokeWidth={2.2} />
      </span>
      <h2 className="font-titre text-[21px] font-extrabold leading-tight text-encre">{title}</h2>
      {description && <p className="text-sm leading-relaxed text-texte-2">{description}</p>}
      {code && <p className="text-xs text-texte-2">Code : {code}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Bloc gris de chargement. Combiner plusieurs blocs dans un conteneur aria-busy. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("block animate-pulse-doux rounded-lg bg-filet", className)} />;
}

/** Liste squelette prête à l'emploi (agenda, patients). */
export function SkeletonList({ rows = 4, label = "Chargement…" }: { rows?: number; label?: string }) {
  return (
    <div aria-busy="true" aria-live="polite" className="flex flex-col gap-2.5">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-[14px]" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className={cn("h-3.5", i % 2 ? "w-3/5" : "w-4/5")} />
            <Skeleton className="h-2.5 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

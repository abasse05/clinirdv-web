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
      <h2 className="font-titre text-titre-section font-bold leading-normal text-encre">{title}</h2>
      {description && <p className="max-w-sm text-corps leading-relaxed text-texte-2">{description}</p>}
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
      <h2 className="font-titre text-titre-section font-extrabold leading-tight text-encre">{title}</h2>
      {description && <p className="text-corps leading-relaxed text-texte-2">{description}</p>}
      {code && <p className="text-detail text-texte-2">Code : {code}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

type TonNotice = "info" | "erreur" | "hors-ligne";

type NoticeProps = {
  /**
   * "info" : session expirée, information ; "erreur" : échec d'une action ;
   * "hors-ligne" : réseau coupé, données en cache affichées (maquette E-Etats).
   */
  ton: TonNotice;
  titre?: ReactNode;
  children?: ReactNode;
  /** Par défaut : cadenas pour "info", alerte pour "erreur", réseau coupé pour "hors-ligne". */
  icon?: IconName;
  className?: string;
};

const NOTICE: Record<TonNotice, { classes: string; icon: IconName }> = {
  info: { classes: "bg-accent-pale text-accent-pale-texte", icon: "lock" },
  erreur: { classes: "bg-danger-pale text-danger-texte", icon: "alert" },
  "hors-ligne": { classes: "bg-encre text-fond", icon: "wifiOff" },
};

/**
 * Bandeau de message en ligne, au-dessus d'un formulaire ou d'une liste.
 * - "info" et "erreur" ne portent pas de rôle ARIA : les placer dans une zone `aria-live`
 *   (ou `role="alert"`) toujours présente dans la page pour qu'ils soient annoncés.
 * - "hors-ligne" porte `role="status"` : annoncé poliment à son apparition.
 *   Titre et texte sur une seule phrase : « Hors connexion. Données de 09h12. … »
 */
export function Notice({ ton, titre, children, icon, className }: NoticeProps) {
  const style = NOTICE[ton];
  const horsLigne = ton === "hors-ligne";
  return (
    <div role={horsLigne ? "status" : undefined} className={cn("flex items-start gap-3 rounded-carte p-4", style.classes, className)}>
      <Icon name={icon ?? style.icon} size={20} strokeWidth={2.2} className="mt-px shrink-0" />
      {horsLigne ? (
        <p className="text-corps leading-relaxed">
          {titre && <strong className="font-bold">{titre}</strong>} {children}
        </p>
      ) : (
        <div className="flex flex-col gap-0.5 text-corps leading-relaxed">
          {titre && <p className="font-bold">{titre}</p>}
          {children && <div>{children}</div>}
        </div>
      )}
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

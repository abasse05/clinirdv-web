import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatDateTitre } from "@/lib/format";
import { BandeTissee } from "@/components/brand/Motif";
import { Avatar } from "@/components/ui/Avatar";

/**
 * En-tête mobile d'un tableau de bord (maquette C-Mobile 02), sur fond structure :
 * date du jour, initiales de l'utilisateur, « Bonjour Adjoua, 19 rendez-vous aujourd’hui »,
 * puis un contenu libre (pastilles `DayCounters surface="structure"`).
 * Sur un écran, le masquer à partir de 1024 px (`className="lg:hidden"`) : l'ordinateur a son propre en-tête.
 * Coins bas `rounded-b-panneau`, comme l'écran de connexion ; bande tissée en pied (en-tête uniquement).
 */
export function DashboardHero({
  jour,
  utilisateur,
  salutation,
  chiffre,
  libelle,
  children,
  className,
}: {
  /** Jour affiché, ISO « 2026-12-07 » ou instant. */
  jour: string | Date;
  /** Nom complet de l'utilisateur connecté, pour ses initiales. */
  utilisateur: string;
  /** « Bonjour Adjoua, » */
  salutation: string;
  /** Le nombre mis en avant, ou un `Skeleton` pendant le chargement. */
  chiffre: ReactNode;
  /** « rendez-vous aujourd’hui » */
  libelle: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("relative overflow-hidden rounded-b-panneau bg-structure text-sur-structure", className)}>
      <div className="px-[22px] pb-7 pt-7">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-accent-pale">{formatDateTitre(jour)}</p>
          <Avatar nom={utilisateur} size="sm" className="rounded-full" />
        </div>
        <h1 className="mt-3.5 font-titre text-[30px] font-bold leading-[1.1]">
          {salutation}
          <br />
          <span className="inline-flex items-baseline text-[56px] font-extrabold tracking-[-0.03em]">{chiffre}</span> {libelle}
        </h1>
        {children && <div className="mt-4">{children}</div>}
      </div>
      <div className="absolute inset-x-0 bottom-0">
        <BandeTissee height={10} />
      </div>
    </header>
  );
}

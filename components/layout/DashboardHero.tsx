import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatDateTitre } from "@/lib/format";
import { FriseTriangles } from "@/components/brand/Motif";
import { Avatar } from "@/components/ui/Avatar";

/**
 * En-tête mobile d'un tableau de bord (maquette C-Mobile 02), sur fond structure :
 * date du jour, initiales de l'utilisateur, « Bonjour Adjoua, 19 rendez-vous aujourd’hui »,
 * puis un contenu libre (pastilles `DayCounters surface="structure"`).
 * Sans `chiffre` (M-Mobile, médecin) : la salutation seule, en 26 px sur la maquette, jeton `titre-ecran` (28) (« Bonjour Dr N’Guessan »),
 * suivie du contenu libre (carte `NextPatientCard disposition="entete"`, tuiles `StatTile ton="voile"`).
 * Sur un écran, le masquer à partir de 1024 px (`className="lg:hidden"`) : l'ordinateur a son propre en-tête.
 * Coins bas `rounded-b-entete` (32 px), comme l'écran de connexion ; frise de triangles en pied (en-tête uniquement).
 * `hrefProfil` : les initiales deviennent un lien (44 px) vers le compte, accès mobile au compte et à la déconnexion.
 */
export function DashboardHero({
  jour,
  utilisateur,
  salutation,
  chiffre,
  libelle,
  hrefProfil,
  children,
  className,
}: {
  /** Jour affiché, ISO « 2026-12-07 » ou instant. */
  jour: string | Date;
  /** Nom complet de l'utilisateur connecté, pour ses initiales. */
  utilisateur: string;
  /** « Bonjour Adjoua, » */
  salutation: string;
  /** Le nombre mis en avant, ou un `Skeleton` pendant le chargement. Facultatif (en-tête du médecin). */
  chiffre?: ReactNode;
  /** « rendez-vous aujourd’hui », avec `chiffre`. */
  libelle?: string;
  /** Lien des initiales (« Mon compte »), sinon simple pastille. */
  hrefProfil?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("relative overflow-hidden rounded-b-entete bg-structure text-sur-structure", className)}>
      <div className="px-[22px] pb-[22px] pt-7">
        <div className="flex items-center justify-between gap-3">
          <p className="text-detail font-semibold text-accent-pale">{formatDateTitre(jour)}</p>
          {hrefProfil ? (
            <Link href={hrefProfil} aria-label="Mon compte" className="-m-0.5 flex size-11 shrink-0 items-center justify-center rounded-full">
              <Avatar nom={utilisateur} variante="profil" />
            </Link>
          ) : (
            <Avatar nom={utilisateur} variante="profil" />
          )}
        </div>
        {chiffre !== undefined ? (
          <h1 className="mt-3.5 font-titre text-titre-ecran font-bold">
            {salutation}
            <br />
            <span className="inline-flex items-baseline text-affiche font-extrabold leading-15">{chiffre}</span> {libelle}
          </h1>
        ) : (
          <h1 className="mt-2.5 font-titre text-titre-ecran font-bold">{salutation}</h1>
        )}
        {children && <div className={chiffre !== undefined ? "mt-4" : "mt-3.5"}>{children}</div>}
      </div>
      <div className="absolute inset-x-0 bottom-0">
        <FriseTriangles />
      </div>
    </header>
  );
}

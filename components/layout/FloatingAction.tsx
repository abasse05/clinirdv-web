import Link from "next/link";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "@/components/icons/Icon";
import { buttonTon } from "@/components/ui/Button";

/**
 * Bouton flottant d'action principale (« Nouveau RDV »), sur mobile et tablette uniquement :
 * à partir de 1024 px, l'action figure dans l'en-tête de l'écran.
 * Placé au-dessus de la barre d'onglets (`--tabbar-encombrement`, zone sûre comprise).
 * L'écran réserve en bas de son contenu la place du bouton (`ESPACE_ACTION_FLOTTANTE`).
 *
 * `labelAccessible` complète le texte visible pour les lecteurs d'écran ; il doit commencer
 * par ce texte (WCAG 2.5.3, commande vocale « Nouveau RDV »).
 */
export function FloatingActionLink({
  href,
  label,
  labelAccessible,
  icon = "plus",
  className,
}: {
  href: string;
  label: string;
  labelAccessible?: string;
  icon?: IconName;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={labelAccessible}
      className={cn(
        "inline-flex items-center justify-center font-bold transition-colors",
        buttonTon("principal"),
        // Maquette C-Mobile : 58 px de haut, rayon 22 (jeton carte, 20), ombre teintée par le jeton action-fonce.
        "fixed bottom-[calc(var(--tabbar-encombrement)+16px)] right-[18px] z-30 h-[58px] gap-2.5 rounded-carte pl-[18px] pr-6 text-corps shadow-lg shadow-action-fonce/30 lg:hidden",
        className,
      )}
    >
      <Icon name={icon} size={22} strokeWidth={2.4} />
      {label}
    </Link>
  );
}

/** Marge basse d'un écran qui affiche un `FloatingActionLink` : hauteur du bouton (58 px) et son écart (16 px). */
export const ESPACE_ACTION_FLOTTANTE = "pb-[74px] lg:pb-0";

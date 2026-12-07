import Link from "next/link";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "@/components/icons/Icon";
import { buttonClasses } from "@/components/ui/Button";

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
      className={buttonClasses({
        variant: "principal",
        size: "lg",
        className: cn("fixed bottom-[calc(var(--tabbar-encombrement)+16px)] right-4 z-30 shadow-lg lg:hidden", className),
      })}
    >
      <Icon name={icon} size={22} strokeWidth={2.4} />
      {label}
    </Link>
  );
}

/** Marge basse d'un écran qui affiche un `FloatingActionLink` : hauteur du bouton (56 px) et son écart. */
export const ESPACE_ACTION_FLOTTANTE = "pb-[72px] lg:pb-0";

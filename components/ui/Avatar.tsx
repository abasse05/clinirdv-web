import { cn } from "@/lib/cn";
import { initiales } from "@/lib/format";

const TONS = [
  "bg-accent-pale text-accent-pale-texte",
  "bg-honore-bg text-honore-fg",
  "bg-annule-bg text-annule-fg",
  "bg-absent-bg text-absent-fg",
] as const;

/** Ton stable par personne : même nom, même couleur, à chaque affichage. */
function tonPour(nom: string) {
  let h = 0;
  for (const c of nom) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TONS[h % TONS.length];
}

type AvatarProps = {
  nom: string;
  size?: "sm" | "md" | "lg";
  /**
   * "personne" (défaut) : pastille carrée arrondie, ton stable calculé d'après le nom (patients, médecins).
   * "profil" : rond de 40 px, accent pâle sur structure, pour l'utilisateur connecté (en-têtes) ; ignore `size`.
   */
  variante?: "personne" | "profil";
  className?: string;
};

/** Initiales dans une pastille arrondie (pas de photo de patient dans l'application). */
export function Avatar({ nom, size = "md", variante = "personne", className }: AvatarProps) {
  const profil = variante === "profil";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center font-bold",
        profil && "size-10 rounded-full bg-accent-pale text-corps text-structure",
        !profil && size === "sm" && "size-9 rounded-xl text-detail",
        !profil && size === "md" && "size-11 rounded-2xl text-corps",
        !profil && size === "lg" && "size-14 rounded-[18px] font-titre text-titre-section font-extrabold",
        !profil && tonPour(nom),
        className,
      )}
    >
      {initiales(nom)}
    </span>
  );
}

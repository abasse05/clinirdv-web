import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Spinner } from "./Spinner";

export type ButtonVariant = "principal" | "structure" | "secondaire" | "contour" | "danger" | "danger-contour" | "fantome";
export type ButtonSize = "sm" | "md" | "lg";

const VARIANTS: Record<ButtonVariant, string> = {
  principal: "bg-action text-sur-action hover:bg-action-fonce",
  structure: "bg-structure text-sur-structure hover:opacity-90",
  secondaire: "border-[1.5px] border-filet bg-fond text-encre hover:bg-surface",
  /** Contour sur fond coloré (carte « Prochain arrivant ») : bordure accent atténuée, fond transparent. */
  contour: "border-[1.5px] border-accent/60 bg-transparent text-encre hover:border-accent",
  danger: "bg-danger text-sur-action hover:opacity-90",
  "danger-contour": "border-[1.5px] border-danger/40 bg-fond text-danger hover:bg-danger-pale",
  fantome: "bg-transparent text-encre hover:bg-lin",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-11 px-3.5 text-[15px]", // 44 px : cible tactile minimale, actions secondaires dans une carte
  md: "h-12 px-[18px] text-[15px]", // 48 px : cible tactile confortable
  lg: "h-14 px-[22px] text-base",
};

/**
 * Couleurs seules d'une variante (fond, texte, bordure, survol), pour un élément au format propre
 * (bouton flottant) : évite de superposer des tailles contradictoires, `cn()` ne fusionnant pas les classes.
 */
export function buttonTon(variant: ButtonVariant): string {
  return VARIANTS[variant];
}

/**
 * Classes d'un bouton du kit, pour donner l'apparence d'un bouton à un lien
 * (`<Link href="/" className={buttonClasses({ variant: "secondaire" })}>`).
 */
export function buttonClasses({
  variant = "principal",
  size = "md",
  fullWidth,
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; fullWidth?: boolean; className?: string } = {}): string {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-bouton font-bold transition-colors",
    "disabled:cursor-not-allowed disabled:opacity-60",
    VARIANTS[variant],
    SIZES[size],
    fullWidth && "w-full",
    className,
  );
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  /** Affiche un indicateur et bloque le bouton pendant une requête. */
  loading?: boolean;
  loadingLabel?: string;
  fullWidth?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "principal",
    size = "md",
    icon,
    loading = false,
    loadingLabel,
    fullWidth,
    className,
    children,
    disabled,
    type = "button",
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, fullWidth, className })}
      {...rest}
    >
      {loading ? <Spinner /> : icon}
      {loading && loadingLabel ? loadingLabel : children}
    </button>
  );
});

import { cn } from "@/lib/cn";

/** Pastille au stéthoscope. Ses couleurs suivent le thème actif. */
export function LogoMark({ size = 44, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="CliniRdv"
      className={cn("shrink-0", className)}
    >
      <rect width="48" height="48" rx="14" fill="var(--logo-fond)" />
      <path d="M15 9V19a9 9 0 0 0 18 0V9" fill="none" stroke="var(--logo-trait)" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M24 28v5a6 6 0 0 0 6 6h2a6 6 0 0 0 6-6v-3"
        fill="none"
        stroke="var(--logo-trait)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="38" cy="26" r="4.5" fill="var(--logo-pavillon)" stroke="var(--logo-trait)" strokeWidth="2" />
      <circle cx="38" cy="26" r="1.5" fill="var(--logo-fond)" />
      <circle cx="15" cy="8" r="2" fill="var(--logo-trait)" />
      <circle cx="33" cy="8" r="2" fill="var(--logo-trait)" />
    </svg>
  );
}

type LogoProps = {
  size?: number;
  /** "clair" sur fond blanc, "sombre" sur la couleur de structure (barre latérale). */
  surface?: "clair" | "sombre";
  className?: string;
};

/** Logo complet : pastille + mot-symbole « CliniRdv ». */
export function Logo({ size = 44, surface = "clair", className }: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={size} />
      <span
        aria-hidden="true"
        className={cn(
          "font-titre font-extrabold tracking-tight",
          surface === "sombre" ? "text-sur-structure" : "text-encre",
        )}
        style={{ fontSize: Math.round(size * 0.64) }}
      >
        Clini<span className={surface === "sombre" ? "text-accent-pale" : "text-action"}>Rdv</span>
      </span>
    </span>
  );
}

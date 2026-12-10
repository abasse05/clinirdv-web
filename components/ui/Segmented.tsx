"use client";

import { cn } from "@/lib/cn";

type SegmentedProps<T extends string> = {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onValueChange: (value: T) => void;
  className?: string;
};

/** Bascule à 2–3 options : Jour / Semaine, Médecins / Comptes… */
export function Segmented<T extends string>({ label, options, value, onValueChange, className }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex rounded-2xl bg-lin p-1", className)}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onValueChange(option.value)}
            className={cn(
              "h-10 flex-1 rounded-xl px-4 text-corps font-bold transition-colors",
              active ? "bg-structure text-sur-structure" : "text-encre hover:bg-fond/60",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

type ChipProps = {
  pressed?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
  className?: string;
};

/** Puce de filtre (spécialité, rôle, médecin…), 44 px de haut (cible tactile). */
export function Chip({ pressed = false, onClick, children, className }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-[1.5px] px-3.5 text-corps font-bold transition-colors",
        pressed ? "border-encre bg-encre text-fond" : "border-filet bg-fond text-encre hover:bg-surface",
        className,
      )}
    >
      {children}
    </button>
  );
}

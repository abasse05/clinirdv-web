"use client";

import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/icons/Icon";

export type RadioCardOption<T extends string> = {
  value: T;
  label: ReactNode;
  description?: ReactNode;
  /** Élément à gauche : initiales, logo, pastille… */
  leading?: ReactNode;
  disabled?: boolean;
};

type RadioCardsProps<T extends string> = {
  legend: ReactNode;
  /** Masque la légende visuellement (elle reste lue par les lecteurs d'écran). */
  hideLegend?: boolean;
  options: RadioCardOption<T>[];
  value: T | null;
  onValueChange: (value: T) => void;
  className?: string;
};

/**
 * Choix unique présenté en grandes cartes (patient, médecin, rôle, thème…).
 * Basé sur de vrais <input type="radio"> : clavier et lecteurs d'écran natifs.
 */
export function RadioCards<T extends string>({
  legend,
  hideLegend,
  options,
  value,
  onValueChange,
  className,
}: RadioCardsProps<T>) {
  const name = useId();
  return (
    <fieldset className={cn("flex flex-col gap-2", className)}>
      <legend className={cn("mb-1.5 text-corps font-semibold text-encre", hideLegend && "sr-only")}>{legend}</legend>
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <label
            key={option.value}
            className={cn(
              "flex min-h-[58px] items-center gap-3 rounded-carte px-3.5 py-2.5 transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-action",
              checked ? "border-[2.5px] border-action bg-accent-pale" : "border-[1.5px] border-filet bg-surface",
              option.disabled ? "cursor-not-allowed opacity-55" : "cursor-pointer",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={checked}
              disabled={option.disabled}
              onChange={() => onValueChange(option.value)}
              className="sr-only"
            />
            {option.leading}
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-encre">{option.label}</span>
              {option.description && <span className="block text-detail text-texte-2">{option.description}</span>}
            </span>
            {!option.disabled && (
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-[26px] shrink-0 items-center justify-center rounded-full",
                  checked ? "bg-action text-sur-action" : "border-2 border-filet",
                )}
              >
                {checked && <Icon name="check" size={14} strokeWidth={3.2} />}
              </span>
            )}
          </label>
        );
      })}
    </fieldset>
  );
}

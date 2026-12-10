"use client";

import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { digitsOnly, formatLocal } from "@/lib/phone";
import { fieldAria, useField } from "./Field";

type PhoneInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  /** Valeur saisie (chiffres ou format libre) ; affichée par paires. */
  value: string;
  /**
   * Reçoit les chiffres saisis, indicatif +225 retiré (`digitsOnly`). Jamais tronqués : au-delà de 10 chiffres,
   * la saisie reste visible et `phoneError()` la refuse.
   */
  onValueChange: (digits: string) => void;
};

/**
 * Téléphone au format ivoirien : indicatif +225 fixe, 10 chiffres
 * affichés par paires. Valider avec phoneError() de lib/phone.
 */
export const PhoneInput = forwardRef<HTMLInputElement, PhoneInputProps>(function PhoneInput(
  { value, onValueChange, className, ...rest },
  ref,
) {
  const field = useField();
  const invalid = Boolean(field?.invalid);
  return (
    <div
      className={cn(
        "flex h-[52px] overflow-hidden rounded-champ bg-surface transition-colors focus-within:border-action",
        invalid ? "border-2 border-danger" : "border-[1.5px] border-filet",
        className,
      )}
    >
      <span aria-hidden="true" className="flex items-center bg-lin px-3.5 font-bold text-texte-3">
        +225
      </span>
      <input
        ref={ref}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        placeholder="07 08 12 34 56"
        value={formatLocal(value)}
        onChange={(e) => onValueChange(digitsOnly(e.target.value))}
        className="min-w-0 flex-1 bg-transparent px-3.5 text-saisie text-encre outline-none placeholder:text-texte-2/70"
        {...fieldAria(field)}
        aria-label={field ? undefined : "Téléphone, indicatif +225"}
        {...rest}
      />
    </div>
  );
});

"use client";

import { createContext, useContext, useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/icons/Icon";

type FieldContextValue = {
  id: string;
  hintId?: string;
  errorId?: string;
  invalid: boolean;
};

const FieldContext = createContext<FieldContextValue | null>(null);

/** Relie automatiquement libellé, aide et message d'erreur au champ qu'il contient. */
export function useField(): FieldContextValue | null {
  return useContext(FieldContext);
}

type FieldProps = {
  label: ReactNode;
  /** Mention « (facultatif) » à côté du libellé. */
  optional?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: ReactNode;
};

export function Field({ label, optional, hint, error, className, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-aide` : undefined;
  const errorId = error ? `${id}-erreur` : undefined;

  return (
    <FieldContext.Provider value={{ id, hintId, errorId, invalid: Boolean(error) }}>
      <div className={cn("flex flex-col gap-1.5", className)}>
        <label htmlFor={id} className="text-corps font-semibold text-encre">
          {label}
          {optional && <span className="font-normal text-texte-2"> (facultatif)</span>}
        </label>
        {children}
        {hint && !error && (
          <p id={hintId} className="text-detail text-texte-2">
            {hint}
          </p>
        )}
        {error && (
          <p id={errorId} className="flex items-start gap-1.5 text-detail text-danger">
            <Icon name="alert" size={16} strokeWidth={2.2} className="mt-px" />
            {error}
          </p>
        )}
      </div>
    </FieldContext.Provider>
  );
}

/** Classes communes aux champs de saisie (hauteur 52 px, rayon 16 px). */
export function fieldClasses(invalid: boolean, extra?: string) {
  return cn(
    "h-[52px] w-full rounded-champ bg-surface px-3.5 text-saisie text-encre placeholder:text-texte-2/70",
    "border-[1.5px] outline-none transition-colors focus:border-action",
    invalid ? "border-danger border-2" : "border-filet",
    "disabled:cursor-not-allowed disabled:opacity-60",
    extra,
  );
}

/** Attributs ARIA à poser sur le champ placé dans un <Field>. */
export function fieldAria(field: FieldContextValue | null) {
  if (!field) return {};
  const describedBy = [field.errorId, field.hintId].filter(Boolean).join(" ") || undefined;
  return {
    id: field.id,
    "aria-invalid": field.invalid || undefined,
    "aria-describedby": describedBy,
  };
}

"use client";

import { forwardRef, useState, type InputHTMLAttributes, type TextareaHTMLAttributes, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/icons/Icon";
import { fieldAria, fieldClasses, useField } from "./Field";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest },
  ref,
) {
  const field = useField();
  return <input ref={ref} className={fieldClasses(Boolean(field?.invalid), className)} {...fieldAria(field)} {...rest} />;
});

/** Champ de recherche avec loupe et bouton d'effacement. */
export const SearchInput = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { onClear?: () => void; label: string }
>(function SearchInput({ className, onClear, label, value, ...rest }, ref) {
  return (
    <div className={cn("relative", className)}>
      <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-texte-2" />
      <input
        ref={ref}
        type="search"
        aria-label={label}
        value={value}
        className={fieldClasses(false, "rounded-[18px] pl-11 pr-12 [&::-webkit-search-cancel-button]:hidden")}
        {...rest}
      />
      {onClear && value ? (
        <button
          type="button"
          onClick={onClear}
          aria-label="Effacer la recherche"
          className="absolute right-1.5 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-[14px] text-texte-2 hover:bg-lin"
        >
          <Icon name="close" size={18} />
        </button>
      ) : null}
    </div>
  );
});

/** Mot de passe avec bouton Afficher / Masquer. */
export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, "type">>(
  function PasswordInput({ className, ...rest }, ref) {
    const field = useField();
    const [visible, setVisible] = useState(false);
    return (
      <div className={cn("relative", className)}>
        <input
          ref={ref}
          type={visible ? "text" : "password"}
          autoComplete="current-password"
          className={fieldClasses(Boolean(field?.invalid), "pr-28")}
          {...fieldAria(field)}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          className="absolute right-1.5 top-1/2 flex h-10 -translate-y-1/2 items-center gap-1.5 rounded-xl px-3 text-corps font-bold text-action hover:bg-lin"
        >
          <Icon name={visible ? "eyeOff" : "eye"} size={18} />
          {visible ? "Masquer" : "Afficher"}
        </button>
      </div>
    );
  },
);

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, rows = 3, ...rest },
  ref,
) {
  const field = useField();
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={fieldClasses(Boolean(field?.invalid), cn("h-auto resize-y py-3 leading-relaxed", className))}
      {...fieldAria(field)}
      {...rest}
    />
  );
});

/** Liste déroulante native, stylée : meilleure accessibilité et vraie roue sur mobile. */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...rest },
  ref,
) {
  const field = useField();
  return (
    <div className={cn("relative", className)}>
      <select
        ref={ref}
        className={fieldClasses(Boolean(field?.invalid), "appearance-none pr-11")}
        {...fieldAria(field)}
        {...rest}
      >
        {children}
      </select>
      <Icon name="chevronDown" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-texte-2" />
    </div>
  );
});

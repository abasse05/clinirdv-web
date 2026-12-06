"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";
import type { Theme } from "@/lib/types";
import { useTheme } from "./ThemeProvider";

const OPTIONS: { value: Theme; label: string; swatch: string }[] = [
  { value: "terracotta", label: "Terracotta", swatch: "#b4532f" },
  { value: "bleu", label: "Bleu médical", swatch: "#1e6fb8" },
];

type ThemeSwitcherProps = {
  /** "sombre" dans la barre latérale (fond de structure), "clair" ailleurs. */
  surface?: "clair" | "sombre";
  /** "vertical" pour un espace étroit (barre latérale). */
  orientation?: "horizontal" | "vertical";
  className?: string;
};

/** Sélecteur de thème : boutons radio accessibles (flèches gauche / droite). */
export function ThemeSwitcher({ surface = "clair", orientation = "horizontal", className }: ThemeSwitcherProps) {
  const { theme, setTheme } = useTheme();
  const labelId = useId();
  const dark = surface === "sombre";

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const next = OPTIONS.find((o) => o.value !== theme);
    if (next) {
      setTheme(next.value);
      const target = event.currentTarget.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`);
      target?.focus();
    }
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <span
        id={labelId}
        className={cn(
          "text-xs font-bold uppercase tracking-wider",
          dark ? "text-structure-texte-2" : "text-texte-2",
        )}
      >
        Thème
      </span>
      <div role="radiogroup" aria-labelledby={labelId} className={cn("flex gap-1.5", orientation === "vertical" && "flex-col")} onKeyDown={onKeyDown}>
        {OPTIONS.map((option) => {
          const checked = option.value === theme;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={checked}
              data-value={option.value}
              tabIndex={checked ? 0 : -1}
              onClick={() => setTheme(option.value)}
              className={cn(
                "flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-[14px] border-2 px-3 text-[13px] font-bold transition-colors",
                orientation === "vertical" ? "justify-start" : "flex-1 justify-center",
                dark
                  ? checked
                    ? "border-accent-pale bg-white/10 text-sur-structure"
                    : "border-transparent bg-white/10 text-structure-texte-2"
                  : checked
                    ? "border-action bg-accent-pale text-encre"
                    : "border-filet bg-fond text-encre",
              )}
            >
              <span
                aria-hidden="true"
                className="size-4 shrink-0 rounded-full"
                style={{
                  background: option.swatch,
                  boxShadow: checked ? `0 0 0 2px ${dark ? "var(--sur-structure)" : "var(--fond)"}` : undefined,
                }}
              />
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { THEMES, type Theme } from "@/lib/types";

export const THEME_STORAGE_KEY = "clinirdv-theme";
export const DEFAULT_THEME: Theme = "terracotta";

/**
 * Script exécuté avant l'affichage pour appliquer le thème mémorisé
 * sans « flash » de l'autre thème. Injecté dans <head> par app/layout.tsx.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="terracotta"&&t!=="bleu"){t="${DEFAULT_THEME}"}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme="${DEFAULT_THEME}"}})();`;

type ThemeContextValue = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isTheme(value: unknown): value is Theme {
  return typeof value === "string" && (THEMES as readonly string[]).includes(value);
}

type ThemeProviderProps = {
  children: ReactNode;
  /**
   * Préférence enregistrée dans le compte (réponse de l'API après connexion).
   * Elle l'emporte sur la valeur mémorisée dans le navigateur.
   */
  initialTheme?: Theme;
  /** Appelé à chaque changement, pour enregistrer la préférence côté API. */
  onThemeChange?: (theme: Theme) => void;
};

export function ThemeProvider({ children, initialTheme, onThemeChange }: ThemeProviderProps) {
  const [theme, setThemeState] = useState<Theme>(initialTheme ?? DEFAULT_THEME);

  // Au montage : préférence du compte, sinon valeur posée par themeInitScript.
  useEffect(() => {
    if (initialTheme) return;
    const current = document.documentElement.dataset.theme;
    if (isTheme(current)) setThemeState(current);
  }, [initialTheme]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Stockage indisponible (navigation privée) : le thème reste appliqué pour la session.
    }
  }, [theme]);

  const setTheme = useCallback(
    (next: Theme) => {
      setThemeState(next);
      onThemeChange?.(next);
    },
    [onThemeChange],
  );

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme doit être utilisé dans <ThemeProvider>.");
  return ctx;
}

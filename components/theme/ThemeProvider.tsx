"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { THEMES, type Theme } from "@/lib/types";

export const THEME_STORAGE_KEY = "clinirdv-theme";
export const DEFAULT_THEME: Theme = "terracotta";

/**
 * Script exécuté avant l'affichage pour appliquer le thème mémorisé
 * sans « flash » de l'autre thème. Injecté dans <head> par app/layout.tsx, avec le nonce
 * de la CSP (sans lui, le navigateur le bloque).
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

/*
 * Côté client, <html data-theme> fait foi : il est posé par themeInitScript
 * avant l'affichage, puis modifié uniquement par setTheme (ou par un autre onglet).
 * Le thème n'est donc pas un état React : on le lit avec useSyncExternalStore.
 */
const abonnes = new Set<() => void>();

function lireTheme(): Theme {
  const t = document.documentElement.dataset.theme;
  return isTheme(t) ? t : DEFAULT_THEME;
}

/** Seule écriture déclenchée par l'utilisateur : DOM, puis stockage, puis abonnés. */
function ecrireTheme(next: Theme) {
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Stockage indisponible (navigation privée, blocage) : thème appliqué pour cet onglet seulement.
  }
  // L'événement « storage » n'est pas émis dans l'onglet d'origine : on notifie nous-mêmes.
  abonnes.forEach((notifier) => notifier());
}

function abonner(notifier: () => void) {
  abonnes.add(notifier);
  // Changement fait dans un autre onglet : on l'applique ici, sans réécrire le stockage.
  const surStockage = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY && event.key !== null) return; // null : localStorage.clear()
    document.documentElement.dataset.theme = isTheme(event.newValue) ? event.newValue : DEFAULT_THEME;
    notifier();
  };
  window.addEventListener("storage", surStockage);
  return () => {
    abonnes.delete(notifier);
    window.removeEventListener("storage", surStockage);
  };
}

type ThemeProviderProps = {
  children: ReactNode;
  /**
   * Thème rendu côté serveur (préférence du compte, renvoyée par l'API après connexion).
   * Pour qu'il l'emporte sur le navigateur, le serveur devra aussi rendre <html data-theme>
   * et poser la valeur (branchement BFF). Côté client, data-theme fait foi.
   */
  initialTheme?: Theme;
  /** Appelé à chaque changement, pour enregistrer la préférence côté API. */
  onThemeChange?: (theme: Theme) => void;
};

export function ThemeProvider({ children, initialTheme, onThemeChange }: ThemeProviderProps) {
  const theme = useSyncExternalStore(abonner, lireTheme, () => initialTheme ?? DEFAULT_THEME);

  const setTheme = useCallback(
    (next: Theme) => {
      ecrireTheme(next);
      onThemeChange?.(next);
    },
    [onThemeChange],
  );

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme doit être utilisé dans <ThemeProvider>.");
  return ctx;
}

"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_THEME, THEME_STORAGE_KEY } from "@/components/theme/ThemeProvider";
import { THEMES, type Theme } from "@/lib/types";
import { EcranErreur } from "./_etats/EcranErreur";
import { classesPolices } from "./fonts/polices";
import "./globals.css";

/*
 * Erreur du layout racine lui-même : ce fichier le remplace, donc pose ses propres <html>, <body>, styles et
 * polices. Pas de script inline (la CSP exige un nonce, que ce composant client ne connaît pas) : le thème
 * choisi est relu dans le stockage local après le montage, Terracotta par défaut.
 */

function themeEnregistre(): Theme {
  try {
    const valeur = window.localStorage.getItem(THEME_STORAGE_KEY);
    return THEMES.find((t) => t === valeur) ?? DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

const sAbonner = () => () => {};

export default function ErreurGlobale({ error, retry }: { error: unknown; retry: () => void }) {
  const theme = useSyncExternalStore(sAbonner, themeEnregistre, () => DEFAULT_THEME);
  return (
    <html lang="fr" data-theme={theme} className={classesPolices}>
      <body>
        <title>Erreur · CliniRdv</title>
        <EcranErreur error={error} retry={retry} />
      </body>
    </html>
  );
}

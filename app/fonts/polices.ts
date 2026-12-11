import localFont from "next/font/local";

/*
 * Polices hébergées dans le projet (aucun appel à Google Fonts au chargement), partagées par le layout racine
 * et `app/global-error.tsx`, qui remplace celui-ci et doit les charger lui-même.
 */

export const bricolage = localFont({
  src: "./BricolageGrotesque-latin-wght.woff2",
  weight: "200 800",
  variable: "--font-bricolage",
  display: "swap",
});

export const figtree = localFont({
  src: "./Figtree-latin-wght.woff2",
  weight: "300 900",
  variable: "--font-figtree",
  display: "swap",
});

/** Classes à poser sur `<html>` : variables `--font-bricolage` et `--font-figtree` (`font-titre`, `font-sans`). */
export const classesPolices = `${bricolage.variable} ${figtree.variable}`;

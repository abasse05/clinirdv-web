import "server-only";
import { INSTANT_DEMO, instant, jourIso } from "@/lib/horloge";
import { modeDemoActif } from "./comptes-demo";

/*
 * Côté serveur de l'horloge (lib/horloge.ts) : c'est ici que l'on décide si « maintenant » est figé.
 * Le layout (app) transmet `horlogeFigee()` au navigateur (HorlogeProvider), les routes /api
 * utilisent `maintenantServeur()` : serveur et navigateur voient la même journée.
 */

/**
 * Instant figé (ISO) en mode démo, `null` sinon (heure réelle).
 * En mode démo seulement, `DEMO_MAINTENANT` (instant ISO avec fuseau, ex. 2026-12-12T09:00:00Z) remplace
 * l'instant par défaut, pour tester une journée vide ou un RDV terminé. Ignorée hors démo, ou si invalide.
 */
export function horlogeFigee(): string | null {
  if (!modeDemoActif()) return null;
  const valeur = process.env.DEMO_MAINTENANT?.trim();
  if (valeur && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(valeur) && !Number.isNaN(Date.parse(valeur))) {
    return new Date(valeur).toISOString();
  }
  return INSTANT_DEMO;
}

/** « Maintenant » côté serveur. */
export function maintenantServeur(): Date {
  return instant(horlogeFigee());
}

/** Jour ISO courant côté serveur, fuseau d'Abidjan. */
export function aujourdhuiServeur(): string {
  return jourIso(maintenantServeur());
}

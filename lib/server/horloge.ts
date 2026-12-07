import "server-only";
import { INSTANT_DEMO, instant, jourIso } from "@/lib/horloge";
import { modeDemoActif } from "./comptes-demo";

/*
 * Côté serveur de l'horloge (lib/horloge.ts) : c'est ici que l'on décide si « maintenant » est figé.
 * Le layout (app) transmet `horlogeFigee()` au navigateur (HorlogeProvider), les routes /api
 * utilisent `maintenantServeur()` : serveur et navigateur voient la même journée.
 */

/** Instant figé (ISO) en mode démo, `null` sinon (heure réelle). */
export function horlogeFigee(): string | null {
  return modeDemoActif() ? INSTANT_DEMO : null;
}

/** « Maintenant » côté serveur. */
export function maintenantServeur(): Date {
  return instant(horlogeFigee());
}

/** Jour ISO courant côté serveur, fuseau d'Abidjan. */
export function aujourdhuiServeur(): string {
  return jourIso(maintenantServeur());
}

"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { jourIso } from "@/lib/horloge";

/*
 * « Maintenant » côté navigateur, alimenté par le layout serveur (app) :
 * - `figee` : instant figé du mode démo (ISO), ou `null` pour l'heure réelle ;
 * - `initial` : heure du serveur au rendu. Le premier rendu client part de la même valeur
 *   que le rendu serveur (pas d'écart d'hydratation), puis l'heure avance chaque minute.
 */

const HorlogeContext = createContext<number | null>(null);

const MINUTE = 60_000;

export function HorlogeProvider({ figee, initial, children }: { figee: string | null; initial: string; children: ReactNode }) {
  const [reel, setReel] = useState(() => Date.parse(initial));

  useEffect(() => {
    if (figee) return;
    let intervalle: ReturnType<typeof setInterval> | undefined;
    // Mise à jour immédiate (après l'hydratation), puis au début de chaque minute.
    const immediat = setTimeout(() => setReel(Date.now()), 0);
    const alignement = setTimeout(() => {
      setReel(Date.now());
      intervalle = setInterval(() => setReel(Date.now()), MINUTE);
    }, MINUTE - (Date.now() % MINUTE));
    return () => {
      clearTimeout(immediat);
      clearTimeout(alignement);
      if (intervalle) clearInterval(intervalle);
    };
  }, [figee]);

  const valeur = figee ? Date.parse(figee) : reel;
  return <HorlogeContext.Provider value={valeur}>{children}</HorlogeContext.Provider>;
}

function useInstant(): number {
  const valeur = useContext(HorlogeContext);
  if (valeur === null) throw new Error("useMaintenant() doit être appelé sous <HorlogeProvider>.");
  return valeur;
}

/** Instant courant de l'application (figé en mode démo). À passer à NextPatientCard, formatRelatif, formatAge… */
export function useMaintenant(): Date {
  const valeur = useInstant();
  return useMemo(() => new Date(valeur), [valeur]);
}

/** Jour courant « 2026-12-07 », fuseau d'Abidjan. */
export function useAujourdhui(): string {
  return jourIso(useMaintenant());
}

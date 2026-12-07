"use client";

import { onlineManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

/**
 * Le navigateur est-il en ligne ? (gestionnaire de TanStack Query, qui met les requêtes en pause hors connexion).
 * Rendu serveur : supposé en ligne.
 */
export function useEnLigne(): boolean {
  return useSyncExternalStore(
    (rappel) => onlineManager.subscribe(rappel),
    () => onlineManager.isOnline(),
    () => true,
  );
}

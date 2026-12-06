"use client";

import { createContext, useContext, type ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import type { SessionUtilisateur } from "@/lib/types";

const SessionContext = createContext<SessionUtilisateur | null>(null);

/**
 * Fournit l'utilisateur connecté aux composants clients.
 * Alimenté par le layout serveur `(app)` ; ne contient jamais de jeton.
 */
export function SessionProvider({ session, children }: { session: SessionUtilisateur; children: ReactNode }) {
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

/** Utilisateur connecté (id, nom complet, rôle). À utiliser sous `SessionProvider`. */
export function useSession(): SessionUtilisateur {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession() doit être appelé sous <SessionProvider>.");
  return session;
}

/** Coque de l'application branchée sur la session courante. */
export function SessionAppShell({ children }: { children: ReactNode }) {
  const session = useSession();
  return <AppShell session={session}>{children}</AppShell>;
}

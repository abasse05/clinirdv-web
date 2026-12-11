"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useToast } from "@/components/ui/Toast";
import { messageErreur } from "@/lib/api";
import { ROUTE_CONNEXION } from "@/lib/navigation";
import { seDeconnecter } from "@/lib/services/auth";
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

/**
 * Déconnexion, partagée par la barre latérale et l'écran Compte (seul bouton de déconnexion sur mobile).
 * À utiliser sous `QueryProvider` : vide le cache de données. `enCours` : bouton en attente.
 */
export function useDeconnexion(): { deconnecter: () => Promise<void>; enCours: boolean } {
  const queryClient = useQueryClient();
  const { show } = useToast();
  const [enCours, setEnCours] = useState(false);

  const deconnecter = useCallback(async () => {
    setEnCours(true);
    try {
      await seDeconnecter();
      // Le client de requêtes survit à la navigation : rien ne doit rester pour le compte suivant.
      queryClient.clear();
      // Chargement complet, et non navigation douce : l'état React et le cache du routeur sont effacés,
      // et « Précédent » redemande la page au serveur (Cache-Control: private, no-store), qui redirige.
      window.location.replace(ROUTE_CONNEXION);
    } catch (erreur) {
      setEnCours(false);
      show({ kind: "erreur", message: messageErreur(erreur) });
    }
  }, [queryClient, show]);

  return { deconnecter, enCours };
}

/**
 * Coque de l'application branchée sur la session courante, avec la déconnexion.
 * À placer sous `QueryProvider` : la déconnexion vide le cache de données.
 */
export function SessionAppShell({ children }: { children: ReactNode }) {
  const session = useSession();
  const { deconnecter } = useDeconnexion();

  return (
    <AppShell session={session} onLogout={deconnecter}>
      {children}
    </AppShell>
  );
}

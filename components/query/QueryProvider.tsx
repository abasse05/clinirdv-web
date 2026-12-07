"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { ApiError } from "@/lib/api";

/*
 * Cache des données côté navigateur (TanStack Query), pour les écrans connectés.
 * Modèle de node_modules/next/dist/docs/app/guides/client-side-data-fetching/tanstack-query.md :
 * un client neuf à chaque rendu serveur, un client unique dans le navigateur.
 * Le cache est vidé à la déconnexion (SessionAppShell) pour ne rien laisser au compte suivant.
 */

/** Erreurs définitives : refaire la requête ne changerait rien. */
const SANS_NOUVELLE_TENTATIVE = new Set([400, 401, 403, 404, 409, 422, 429]);

function creerClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (echecs, erreur) => {
          if (erreur instanceof ApiError && SANS_NOUVELLE_TENTATIVE.has(erreur.status)) return false;
          return echecs < 2;
        },
      },
      mutations: { retry: false },
    },
  });
}

let clientNavigateur: QueryClient | undefined;

function client() {
  if (typeof window === "undefined") return creerClient();
  clientNavigateur ??= creerClient();
  return clientNavigateur;
}

/*
 * Outils de développement : import dynamique dans la seule branche « development ».
 * En production, la branche disparaît à la compilation : le paquet (devDependency)
 * n'est ni requis ni embarqué.
 */
const Devtools =
  process.env.NODE_ENV === "development"
    ? dynamic(() => import("@tanstack/react-query-devtools").then((m) => m.ReactQueryDevtools), { ssr: false })
    : null;

export function QueryProvider({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={client()}>
      {children}
      {Devtools && <Devtools initialIsOpen={false} buttonPosition="top-right" />}
    </QueryClientProvider>
  );
}

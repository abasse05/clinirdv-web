"use client";

import Link from "next/link";
import { Button, buttonClasses } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/States";
import { ROUTE_ACCUEIL } from "@/lib/navigation";

/**
 * Erreur inattendue d'un écran (planche E-Etats, « Erreur serveur ») : message, code support, « Réessayer »
 * (`retry` de Next : recharge les données et refait le rendu) et « Retour à l’accueil ».
 * Partagé par `app/error.tsx`, `app/(app)/error.tsx` et `app/global-error.tsx`.
 * Le code reprend `digest`, identifiant de l'erreur dans les journaux du serveur ; le message d'origine n'est
 * jamais affiché ni écrit dans la console (il pourrait contenir une donnée patient).
 */
export function EcranErreur({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl items-center px-4 py-8 sm:px-6">
      <h1 className="sr-only">Erreur</h1>
      <ErrorState
        title="Une erreur est survenue"
        description="Cet écran n’a pas pu s’afficher. Réessayez dans un instant ; si le problème persiste, prévenez l’administrateur en lui donnant le code ci-dessous."
        code={digest ? `ERR-500 · ${digest}` : "ERR-500"}
        action={
          <div className="flex flex-wrap gap-3">
            <Button variant="contour" onClick={() => retry()}>
              Réessayer
            </Button>
            <Link href={ROUTE_ACCUEIL} className={buttonClasses({ variant: "fantome" })}>
              Retour à l’accueil
            </Link>
          </div>
        }
      />
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/States";
import { ROUTE_ACCUEIL } from "@/lib/navigation";

export const metadata: Metadata = { title: "Page introuvable" };

/**
 * 404 : adresse inconnue (aucune planche dédiée ; même gabarit que l'accès refusé, E-Etats).
 * Rendue dans le layout racine, sans la coque de l'application. Sans session, `proxy.ts` redirige d'abord
 * vers la connexion : la 404 n'est visible qu'une fois connecté (aucun indice sur les adresses existantes).
 */
export default function PageIntrouvable() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl items-center px-4 py-8 sm:px-6">
      <h1 className="sr-only">Page introuvable</h1>
      <ErrorState
        icon="search"
        title="Page introuvable"
        description="Cette adresse n’existe pas ou n’est plus disponible. Vérifiez le lien, ou revenez à l’accueil."
        code="404"
        action={
          <Link href={ROUTE_ACCUEIL} className={buttonClasses({ variant: "secondaire" })}>
            Retour à l’accueil
          </Link>
        }
      />
    </main>
  );
}

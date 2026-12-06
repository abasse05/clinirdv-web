import type { Metadata } from "next";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/States";
import { ROUTE_ACCUEIL } from "@/lib/navigation";

export const metadata: Metadata = { title: "Accès refusé" };

/** 403 : rôle insuffisant pour la page demandée (planche E-Etats). */
export default function AccesRefusePage() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl items-center px-4 py-8 sm:px-6">
      <h1 className="sr-only">Accès refusé</h1>
      <ErrorState
        icon="lock"
        title="Accès refusé"
        description="Votre rôle ne permet pas d’ouvrir cette page. Si vous pensez qu’il s’agit d’une erreur, contactez l’administrateur de la clinique."
        code="403"
        action={
          <Link href={ROUTE_ACCUEIL} className={buttonClasses({ variant: "secondaire" })}>
            Retour à l’accueil
          </Link>
        }
      />
    </main>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { BandeTissee } from "@/components/brand/Motif";
import { ROUTE_ACCUEIL, cheminConnexion } from "@/lib/navigation";
import { lireEtatSession } from "@/lib/server/session";
import { FormulaireMotDePasse } from "./FormulaireMotDePasse";

export const metadata: Metadata = { title: "Choisissez votre mot de passe" };

/**
 * Choix du mot de passe après une connexion avec un mot de passe temporaire (planche E-Etats,
 * « Première connexion · mot de passe à changer »). Même gabarit que la connexion.
 * Le proxy y envoie toute page tant que le mot de passe n'est pas changé ; cette page revérifie le compte.
 */
export default async function NouveauMotDePassePage() {
  const { session, perimee, motDePasseAChanger } = await lireEtatSession();
  if (!session) redirect(cheminConnexion(null, perimee));
  if (!motDePasseAChanger) redirect(ROUTE_ACCUEIL);

  return (
    <main className="flex min-h-dvh flex-col bg-fond lg:grid lg:grid-cols-2">
      <header className="overflow-hidden rounded-b-entete bg-structure text-sur-structure lg:flex lg:flex-col lg:rounded-none">
        <BandeTissee />
        <div className="px-7 pb-9 pt-11 lg:flex lg:flex-1 lg:flex-col lg:justify-center lg:px-16 lg:py-16">
          <div className="flex flex-col gap-0.5">
            <Logo size={44} surface="sombre" />
            <p className="pl-[54px] text-detail font-semibold text-structure-texte-2">Clinique Les Palmiers – Cocody</p>
          </div>
          <p className="mb-2 mt-[30px] font-titre text-titre-ecran font-extrabold text-balance">Bienvenue, {session.nomComplet}.</p>
          <p className="max-w-md text-corps leading-normal">
            Votre mot de passe actuel est temporaire. Choisissez le vôtre pour continuer : personne d’autre ne le connaîtra.
          </p>
        </div>
      </header>

      <div className="flex flex-1 flex-col px-7 pb-[30px] pt-8 lg:items-center lg:justify-center lg:px-16 lg:py-16">
        <div className="w-full lg:max-w-[400px]">
          <FormulaireMotDePasse />
        </div>
      </div>
    </main>
  );
}

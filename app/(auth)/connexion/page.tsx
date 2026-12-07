import type { Metadata } from "next";
import { Logo } from "@/components/brand/Logo";
import { BandeTissee } from "@/components/brand/Motif";
import { PARAM_EXPIREE, PARAM_RETOUR, ROUTE_ACCUEIL, cheminRetourSur } from "@/lib/navigation";
import { COMPTES_DEMO, MOT_DE_PASSE_DEMO, modeDemoActif } from "@/lib/server/comptes-demo";
import { FormulaireConnexion, type CompteDemo } from "./FormulaireConnexion";

export const metadata: Metadata = { title: "Connexion" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Connexion (planche C-Mobile « 01 · Connexion »).
 * Mobile : en-tête `structure` puis formulaire. Ordinateur (lg) : deux colonnes.
 */
export default async function ConnexionPage({ searchParams }: Props) {
  const params = await searchParams;
  const retour = params[PARAM_RETOUR];
  const cible = cheminRetourSur(typeof retour === "string" ? retour : null) ?? ROUTE_ACCUEIL;
  const sessionExpiree = params[PARAM_EXPIREE] === "1";

  // Comptes de démonstration : développement ET AUTH_MODE=demo uniquement. NODE_ENV est figé au
  // build : en production cette branche disparaît et le mot de passe n'est jamais envoyé au navigateur.
  const comptesDemo: CompteDemo[] | null =
    process.env.NODE_ENV === "development" && modeDemoActif()
      ? COMPTES_DEMO.map(({ email, nomComplet, role }) => ({ email, nomComplet, role, motDePasse: MOT_DE_PASSE_DEMO }))
      : null;

  return (
    <main className="flex min-h-dvh flex-col bg-fond lg:grid lg:grid-cols-2">
      <header className="overflow-hidden rounded-b-panneau bg-structure text-sur-structure lg:flex lg:flex-col lg:rounded-none">
        <BandeTissee />
        <div className="px-7 pb-9 pt-11 lg:flex lg:flex-1 lg:flex-col lg:justify-center lg:px-16 lg:py-16">
          <div className="flex flex-col gap-0.5">
            <Logo size={44} surface="sombre" />
            {/* Aligné sous le mot-symbole : pastille 44 px + écart 10 px. */}
            <p className="pl-[54px] text-[13px] font-semibold text-structure-texte-2">Clinique Les Palmiers – Cocody</p>
          </div>
          <h1 className="mb-2 mt-[30px] font-titre text-[56px] font-extrabold leading-[0.95] tracking-[-0.02em]">
            Akwaba.
          </h1>
          <p className="max-w-md text-base leading-normal">
            Bienvenue sur CliniRdv. Connectez-vous avec le compte remis par l’administrateur.
          </p>
        </div>
      </header>

      <div className="flex flex-1 flex-col px-7 pb-[30px] pt-8 lg:items-center lg:justify-center lg:px-16 lg:py-16">
        <div className="w-full lg:max-w-[400px]">
          <FormulaireConnexion cible={cible} sessionExpiree={sessionExpiree} comptesDemo={comptesDemo} />
        </div>
        <p className="mt-auto pt-8 text-center text-[13px] leading-normal text-texte-2 lg:mt-8 lg:max-w-[400px] lg:pt-0">
          Pas encore de compte{" "}? Demandez à l’administrateur de la clinique de vous en créer un.
        </p>
      </div>
    </main>
  );
}

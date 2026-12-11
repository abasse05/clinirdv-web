import type { Metadata } from "next";
import { lirePriseRdv } from "@/lib/prise-rdv";
import { EcranPriseRdv } from "./EcranPriseRdv";

type Params = Record<string, string | string[] | undefined>;

export async function generateMetadata({ searchParams }: { searchParams: Promise<Params> }): Promise<Metadata> {
  const { rdv } = await searchParams;
  return { title: rdv ? "Reprogrammer un rendez-vous" : "Nouveau rendez-vous" };
}

/**
 * Prise de RDV et reprogrammation (maquettes R-Mobile, R-Bureau, BL-PriseRdv, E-Etats), Secrétaire et Admin (layout).
 * `?patient=&medecin=&debut=&etape=&retour=` ou `?rdv=&debut=&etape=&retour=` : une valeur absente ou invalide est
 * ignorée (lib/prise-rdv.ts), `retour` n'accepte qu'un chemin interne.
 */
export default async function NouveauRendezVousPage({ searchParams }: { searchParams: Promise<Params> }) {
  return <EcranPriseRdv etat={lirePriseRdv(await searchParams)} />;
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROUTE_CONNEXION } from "@/lib/navigation";
import { lireSession } from "@/lib/server/session";
import type { Role } from "@/lib/types";
import { TableauMedecin } from "./_accueil/TableauMedecin";
import { TableauSecretaire } from "./_accueil/TableauSecretaire";
import { EcranAVenir } from "./_ecran-a-venir/EcranAVenir";

export const metadata: Metadata = { title: "Accueil" };

const ECRANS: Record<Role, { titre: string; planches: readonly string[] }> = {
  Secretaire: { titre: "Tableau de bord", planches: ["C-Mobile", "C-Bureau-Tableau"] },
  Medecin: { titre: "Ma journée", planches: ["M-Mobile", "M-Bureau"] },
  Admin: { titre: "Tableau de bord", planches: ["AD-Bureau"] },
};

export default async function AccueilPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await lireSession();
  if (!session) redirect(ROUTE_CONNEXION);
  if (session.role === "Secretaire") return <TableauSecretaire />;
  if (session.role === "Medecin") {
    // `?rdv=<id>` : RDV choisi (détail sur mobile, carte sur ordinateur).
    const { rdv } = await searchParams;
    return <TableauMedecin rdvId={typeof rdv === "string" && rdv ? rdv : null} />;
  }
  // Admin (4d) : à venir.
  const ecran = ECRANS[session.role];
  return <EcranAVenir titre={ecran.titre} planches={ecran.planches} />;
}

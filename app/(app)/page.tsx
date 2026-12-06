import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROUTE_CONNEXION } from "@/lib/navigation";
import { lireSession } from "@/lib/server/session";
import type { Role } from "@/lib/types";
import { EcranAVenir } from "./_ecran-a-venir/EcranAVenir";

export const metadata: Metadata = { title: "Accueil" };

const ECRANS: Record<Role, { titre: string; planches: readonly string[] }> = {
  Secretaire: { titre: "Tableau de bord", planches: ["C-Mobile", "C-Bureau-Tableau"] },
  Medecin: { titre: "Ma journée", planches: ["M-Mobile", "M-Bureau"] },
  Admin: { titre: "Tableau de bord", planches: ["AD-Bureau"] },
};

export default async function AccueilPage() {
  const session = await lireSession();
  if (!session) redirect(ROUTE_CONNEXION);
  const ecran = ECRANS[session.role];
  return <EcranAVenir titre={ecran.titre} planches={ecran.planches} />;
}

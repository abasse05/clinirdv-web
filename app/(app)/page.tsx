import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { estJourIso } from "@/lib/horloge";
import { ROUTE_CONNEXION } from "@/lib/navigation";
import { lirePeriode } from "@/lib/periodes";
import { lireSession } from "@/lib/server/session";
import { TableauAdmin } from "./_accueil/TableauAdmin";
import { TableauMedecin } from "./_accueil/TableauMedecin";
import { TableauSecretaire } from "./_accueil/TableauSecretaire";

export const metadata: Metadata = { title: "Accueil" };

export default async function AccueilPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await lireSession();
  if (!session) redirect(ROUTE_CONNEXION);
  if (session.role === "Secretaire") return <TableauSecretaire />;
  if (session.role === "Medecin") {
    // `?rdv=<id>` : RDV choisi (détail sur mobile, carte sur ordinateur).
    const { rdv } = await searchParams;
    return <TableauMedecin rdvId={typeof rdv === "string" && rdv ? rdv : null} />;
  }
  // Admin : `?periode=jour|semaine|mois&date=AAAA-MM-JJ` ; une valeur absente ou invalide est ignorée
  // (semaine en cours par défaut).
  const { periode, date } = await searchParams;
  return (
    <TableauAdmin
      periode={typeof periode === "string" ? lirePeriode(periode) : null}
      date={typeof date === "string" && estJourIso(date) ? date : null}
    />
  );
}

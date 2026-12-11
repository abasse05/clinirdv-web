import type { Metadata } from "next";
import { cheminRetourSur } from "@/lib/navigation";
import { EcranFormulairePatient } from "../../FormulairePatient";

export const metadata: Metadata = { title: "Nouveau patient" };

type Params = Record<string, string | string[] | undefined>;

/**
 * Création d'un dossier patient (P-Mobile 04 ; même formulaire que PF-Bureau).
 * `?retour=` (chemin interne) : lancée depuis la prise de RDV, la création y revient avec le nouveau patient.
 */
export default async function NouveauPatientPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { retour } = await searchParams;
  return <EcranFormulairePatient patientId={null} retour={cheminRetourSur(typeof retour === "string" ? retour : null)} />;
}

import type { Metadata } from "next";
import { EcranFormulairePatient } from "../../FormulairePatient";

export const metadata: Metadata = { title: "Nouveau patient" };

/** Création d'un dossier patient (P-Mobile 04 ; même formulaire que PF-Bureau). */
export default function NouveauPatientPage() {
  return <EcranFormulairePatient patientId={null} />;
}

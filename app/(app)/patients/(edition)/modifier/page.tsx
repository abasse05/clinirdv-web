import type { Metadata } from "next";
import { EcranFormulairePatient } from "../../FormulairePatient";

export const metadata: Metadata = { title: "Modifier le patient" };

const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;

type Params = Record<string, string | string[] | undefined>;

/** Modification d'un dossier patient (PF-Bureau, BL-FormPatient) : `?patient=<id>`. */
export default async function ModifierPatientPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { patient } = await searchParams;
  const id = typeof patient === "string" && RE_ID.test(patient) ? patient : "";
  return <EcranFormulairePatient patientId={id} />;
}

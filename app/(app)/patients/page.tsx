import type { Metadata } from "next";
import { EcranAVenir } from "@/app/(app)/_ecran-a-venir/EcranAVenir";

export const metadata: Metadata = { title: "Patients" };

const PLANCHES = ["P-Mobile", "P-Bureau", "PF-Bureau"] as const;

export default function PatientsPage() {
  return <EcranAVenir titre="Patients" planches={PLANCHES} />;
}

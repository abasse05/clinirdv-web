import type { Metadata } from "next";
import { EcranAVenir } from "@/app/(app)/_ecran-a-venir/EcranAVenir";

export const metadata: Metadata = { title: "Médecins" };

const PLANCHES = ["G-Mobile", "G-Bureau-Medecins"] as const;

export default function MedecinsPage() {
  return <EcranAVenir titre="Médecins" planches={PLANCHES} />;
}

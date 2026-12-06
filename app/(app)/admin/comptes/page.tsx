import type { Metadata } from "next";
import { EcranAVenir } from "@/app/(app)/_ecran-a-venir/EcranAVenir";

export const metadata: Metadata = { title: "Comptes" };

const PLANCHES = ["G-Mobile", "G-Bureau-Comptes"] as const;

export default function ComptesPage() {
  return <EcranAVenir titre="Comptes" planches={PLANCHES} />;
}

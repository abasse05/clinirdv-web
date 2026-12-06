import type { Metadata } from "next";
import { EcranAVenir } from "@/app/(app)/_ecran-a-venir/EcranAVenir";

export const metadata: Metadata = { title: "Nouveau rendez-vous" };

const PLANCHES = ["R-Mobile", "R-Bureau"] as const;

export default function NouveauRendezVousPage() {
  return <EcranAVenir titre="Nouveau rendez-vous" planches={PLANCHES} />;
}

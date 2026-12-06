import type { Metadata } from "next";
import { EcranAVenir } from "@/app/(app)/_ecran-a-venir/EcranAVenir";

export const metadata: Metadata = { title: "Journal d’audit" };

const PLANCHES = ["J-Mobile", "J-Bureau"] as const;

export default function JournalPage() {
  return <EcranAVenir titre="Journal d’audit" planches={PLANCHES} />;
}

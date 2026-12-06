import type { Metadata } from "next";
import { EcranAVenir } from "@/app/(app)/_ecran-a-venir/EcranAVenir";

export const metadata: Metadata = { title: "Compte" };

const PLANCHES = ["C-Bleu-Mobile (Apparence et thème)"] as const;

export default function ComptePage() {
  return <EcranAVenir titre="Compte" planches={PLANCHES} />;
}

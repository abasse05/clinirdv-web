import type { Metadata } from "next";
import { EcranAVenir } from "@/app/(app)/_ecran-a-venir/EcranAVenir";

export const metadata: Metadata = { title: "Agenda" };

const PLANCHES = ["C-Mobile (agenda jour)", "C-Bureau-Agenda"] as const;

export default function AgendaPage() {
  return <EcranAVenir titre="Agenda" planches={PLANCHES} />;
}

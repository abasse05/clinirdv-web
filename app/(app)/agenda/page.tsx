import type { Metadata } from "next";
import { lireVueAgenda } from "@/lib/agenda";
import { estJourIso } from "@/lib/horloge";
import { EcranAgenda } from "./EcranAgenda";

export const metadata: Metadata = { title: "Agenda" };

/** Identifiant lisible dans l'URL (même forme que celle acceptée par les routes /api). */
const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;

type Params = Record<string, string | string[] | undefined>;

/**
 * Agenda (maquettes C-Bureau-Agenda, BL-Agenda, C-Mobile 03, E-Etats).
 * `?date=AAAA-MM-JJ&vue=jour|semaine&medecin=<id>&rdv=<id>` : une valeur absente ou invalide est ignorée
 * (aujourd'hui, vue jour, tous les médecins, aucun RDV choisi). Pour un médecin, `medecin` est ignoré :
 * le serveur ne lui renvoie que ses propres RDV.
 */
export default async function AgendaPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { date, vue, medecin, rdv } = await searchParams;
  const texte = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);
  const id = (v: string | string[] | undefined) => {
    const t = texte(v);
    return t && RE_ID.test(t) ? t : null;
  };
  const jour = texte(date);
  return <EcranAgenda date={jour && estJourIso(jour) ? jour : null} vue={lireVueAgenda(texte(vue))} medecin={id(medecin)} rdv={id(rdv)} />;
}

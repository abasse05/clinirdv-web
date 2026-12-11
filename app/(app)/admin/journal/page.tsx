import type { Metadata } from "next";
import { lireEtatJournal } from "@/lib/audit";
import { EcranJournal } from "./EcranJournal";

export const metadata: Metadata = { title: "Journal d’audit" };

type Params = Record<string, string | string[] | undefined>;

/**
 * Journal d'audit, Admin, lecture seule (maquettes J-Mobile, J-Bureau, BL-Journal).
 * `?utilisateur=<id>&type=<TypeAudit>&periode=aujourdhui|7j|30j|perso[&du=&au=]&page=<n>&entree=<id>` ;
 * une valeur invalide est ignorée (`lireEtatJournal`). `?entree=` est aussi utilisé par le tableau de bord Admin.
 * Accès : layout `admin/` (`exigerRole(["Admin"])`).
 */
export default async function JournalPage({ searchParams }: { searchParams: Promise<Params> }) {
  return <EcranJournal etat={lireEtatJournal(await searchParams)} />;
}

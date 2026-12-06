import type { ReactNode } from "react";
import { exigerRole } from "@/lib/server/session";

/** Second verrou côté rendu (le proxy redirige déjà) : Secrétaire et Admin. */
export default async function NouveauRendezVousLayout({ children }: { children: ReactNode }) {
  await exigerRole(["Secretaire", "Admin"]);
  return children;
}

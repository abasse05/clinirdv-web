import type { ReactNode } from "react";
import { exigerRole } from "@/lib/server/session";

/** Second verrou côté rendu (le proxy redirige déjà) : formulaires de dossier patient, Secrétaire et Admin. */
export default async function EditionPatientLayout({ children }: { children: ReactNode }) {
  await exigerRole(["Secretaire", "Admin"]);
  return children;
}

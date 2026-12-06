import type { ReactNode } from "react";
import { exigerRole } from "@/lib/server/session";

/** Second verrou côté rendu (le proxy redirige déjà) : réservé à l'Admin. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await exigerRole(["Admin"]);
  return children;
}

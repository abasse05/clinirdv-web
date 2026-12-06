import "server-only";
import type { SessionUtilisateur } from "@/lib/types";

/**
 * Comptes de démonstration, acceptés uniquement si AUTH_MODE=demo (voir .env.example).
 * Mêmes identifiants que les sessions du kit (`lib/demo.ts`), redéclarés ici car
 * `lib/demo.ts` est réservé au kit et aux services.
 * Disparaît au branchement de l'API .NET.
 */
export const MOT_DE_PASSE_DEMO = "Palmiers2026!";

export const COMPTES_DEMO: readonly (SessionUtilisateur & { email: string })[] = [
  { id: "u-ya", nomComplet: "Yapi Adjoua", email: "secretariat@lespalmiers.ci", role: "Secretaire" },
  { id: "u-np", nomComplet: "Dr N’Guessan Paul", email: "n.paul@lespalmiers.ci", role: "Medecin" },
  { id: "u-ks", nomComplet: "Kouadio Serge", email: "s.kouadio@lespalmiers.ci", role: "Admin" },
];

/** Vrai seulement si le mode démo est activé explicitement. */
export function modeDemoActif(): boolean {
  return process.env.AUTH_MODE === "demo";
}

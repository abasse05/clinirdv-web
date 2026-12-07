import "server-only";
import type { Medecin, SessionUtilisateur } from "@/lib/types";
import { probleme } from "../http";
import { lireMedecins } from "./magasin";

/*
 * Droits appliqués par les routes de démo, à l'image de ce que fera l'API .NET :
 * le périmètre d'un médecin se déduit de son compte (session), jamais d'un paramètre de requête.
 */

/** Fiche médecin rattachée au compte connecté (`Medecin.utilisateurId`), ou `null`. */
export function medecinDeSession(session: SessionUtilisateur): Medecin | null {
  if (session.role !== "Medecin") return null;
  return lireMedecins().find((m) => m.utilisateurId === session.id) ?? null;
}

/**
 * Filtre « médecin » à appliquer à une liste de RDV, ou une réponse 403.
 * - Secrétaire, Admin : le filtre demandé (ou aucun).
 * - Médecin : toujours ses propres RDV ; demander ceux d'un confrère → 403.
 */
export function perimetreRendezVous(session: SessionUtilisateur, medecinIdDemande: string | null): { medecinId: string | null } | Response {
  if (session.role !== "Medecin") return { medecinId: medecinIdDemande };
  const moi = medecinDeSession(session);
  if (!moi) return accesRefuse();
  if (medecinIdDemande && medecinIdDemande !== moi.id) return accesRefuse();
  return { medecinId: moi.id };
}

export function accesRefuse(): Response {
  return probleme(403, "Accès refusé", "Vous ne voyez que vos propres patients et rendez-vous.");
}

import "server-only";
import type { Medecin, RendezVous, SessionUtilisateur } from "@/lib/types";
import { probleme } from "../http";
import { lireMedecins, lireRendezVousDuPatient } from "./magasin";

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

/**
 * Modification d'un RDV : Secrétaire et Admin sur tous ; Médecin sur ses seuls RDV (sinon 403).
 * Renvoie `null` si l'accès est permis, sinon la réponse 403.
 */
export function refusProprietaire(session: SessionUtilisateur, rdv: Pick<RendezVous, "medecin">): Response | null {
  if (session.role !== "Medecin") return null;
  const moi = medecinDeSession(session);
  return moi && moi.id === rdv.medecin.id ? null : accesRefuse();
}

/**
 * Lecture du dossier d'un patient : Secrétaire et Admin, tous les patients (filtre `null`) ;
 * Médecin, un patient qui a au moins un RDV avec lui, et seulement ces RDV-là (filtre = son id). Sinon 403.
 */
export function perimetrePatient(session: SessionUtilisateur, patientId: string): { medecinId: string | null } | Response {
  if (session.role !== "Medecin") return { medecinId: null };
  const moi = medecinDeSession(session);
  if (!moi) return accesRefuse();
  return lireRendezVousDuPatient(patientId, moi.id).length > 0 ? { medecinId: moi.id } : accesRefuse();
}

export function accesRefuse(): Response {
  return probleme(403, "Accès refusé", "Vous ne voyez que vos propres patients et rendez-vous.");
}

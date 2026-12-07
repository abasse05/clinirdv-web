import "server-only";
import { formatHeure, formatJourCourt, nomPatient } from "@/lib/format";
import type { ChangementChamp, Role, RendezVous, SessionUtilisateur, TypeAudit } from "@/lib/types";
import { delaiDemo } from "./demo/delai";
import { refusProprietaire } from "./demo/droits";
import { ajouterAudit, lireRendezVousParId } from "./demo/magasin";
import { lireIfMatch, probleme, protegerRoute, versionPerimee } from "./http";

/*
 * Socle commun des routes de modification d'un rendez-vous (/api/rendez-vous/{id}/…) :
 * arrivée, statut, annulation, restauration. Ordre des contrôles (docs/api/regles-rendez-vous.md, § 6) :
 * Origin, session, rôle → 400 (id, If-Match, corps) → relais ou démo → 404 → 403 périmètre
 * → 409 version périmée → 409 état incompatible.
 */

export const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Paramètres du segment dynamique (type explicite : ne dépend pas des types générés par next dev/build). */
export type ContexteId = { params: Promise<{ id: string }> };

export const ROLES_STATUT: readonly Role[] = ["Medecin", "Secretaire", "Admin"];

/** Origin, session, rôle, identifiant et `If-Match` : la session, l'id et la version attendue, ou une réponse d'erreur. */
export async function entreeModificationRdv(
  request: Request,
  ctx: ContexteId,
  roles: readonly Role[],
): Promise<{ session: SessionUtilisateur; id: string; version: string } | Response> {
  const session = await protegerRoute(request, { roles });
  if (session instanceof Response) return session;
  const { id } = await ctx.params;
  if (!RE_ID.test(id)) return probleme(400, "Requête invalide", "Identifiant de rendez-vous invalide.");
  const version = lireIfMatch(request);
  if (version instanceof Response) return version;
  return { session, id, version };
}

/** Démo : délai simulé, puis 404, 403 (médecin d'un confrère), 409 version périmée. Renvoie le RDV à modifier. */
export async function chargerRdvDemo(session: SessionUtilisateur, id: string, version: string): Promise<RendezVous | Response> {
  await delaiDemo();
  const rdv = lireRendezVousParId(id);
  if (!rdv) return rdvIntrouvable();
  const interdit = refusProprietaire(session, rdv);
  if (interdit) return interdit;
  // If-Match est une précondition : elle passe avant les règles métier (RFC 9110, § 13.2.2).
  if (rdv.version !== version) return versionPerimee();
  return rdv;
}

export function rdvIntrouvable(): Response {
  return probleme(404, "Rendez-vous introuvable", "Ce rendez-vous n’existe pas.");
}

/** Démo : entrée du journal d'audit pour une modification de RDV (libellé « Nom Prénoms · lun. 7 déc. 09h30 »). */
export function journaliserRdv(
  session: SessionUtilisateur,
  maintenant: Date,
  rdv: RendezVous,
  type: TypeAudit,
  action: string,
  changements: ChangementChamp[],
): void {
  ajouterAudit({
    date: maintenant.toISOString(),
    utilisateur: { id: session.id, nomComplet: session.nomComplet, role: session.role },
    type,
    action,
    entite: { type: "RendezVous", id: rdv.id, libelle: `${nomPatient(rdv.patient)} · ${formatJourCourt(rdv.debut)} ${formatHeure(rdv.debut)}` },
    changements,
  });
}

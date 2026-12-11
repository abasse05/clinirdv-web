import "server-only";
import { formatHeure, formatJourCourt, nomMedecin, nomPatient } from "@/lib/format";
import { finCreneau, prochainsCreneauxLibres, rdvDuPatientSurCreneau, rdvSurCreneau, refusCreneau } from "@/lib/regles-creneau";
import { MESSAGES_REFUS } from "@/lib/regles-rdv";
import {
  TYPES_PROBLEME,
  type ChangementChamp,
  type Creneau,
  type Medecin,
  type RaisonRefus,
  type Role,
  type RendezVous,
  type SessionUtilisateur,
  type TypeAudit,
} from "@/lib/types";
import { delaiDemo } from "./demo/delai";
import { refusProprietaire } from "./demo/droits";
import { ajouterAudit, lireRendezVousParId, lireTousRendezVous } from "./demo/magasin";
import { lireIfMatch, probleme, protegerRoute, versionPerimee } from "./http";

/*
 * Socle commun des routes de modification d'un rendez-vous (/api/rendez-vous/{id}/…) :
 * arrivée, statut, annulation, restauration, reprogrammation ; réponses d'erreur de la prise de RDV.
 * Ordre des contrôles (docs/api/regles-rendez-vous.md, § 6) :
 * Origin, session, rôle → 400 (id, If-Match, corps) → relais ou démo → 404 → 403 périmètre
 * → 409 version périmée → 409 état incompatible.
 */

export const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Paramètres du segment dynamique (type explicite : ne dépend pas des types générés par next dev/build). */
export type ContexteId = { params: Promise<{ id: string }> };

export const ROLES_STATUT: readonly Role[] = ["Medecin", "Secretaire", "Admin"];

/** Prise de RDV et reprogrammation : le secrétariat et l'Admin (le médecin passe par le secrétariat). */
export const ROLES_PRISE_RDV: readonly Role[] = ["Secretaire", "Admin"];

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

/** 409 `creneau-pris` : le créneau demandé est occupé ; les 3 prochains créneaux libres du même médecin. */
export function creneauPris(creneauxProposes: Creneau[]): Response {
  return probleme(
    409,
    "Créneau déjà pris",
    "Ce créneau vient d’être pris par un autre rendez-vous.",
    undefined,
    TYPES_PROBLEME.creneauPris,
    { creneauxProposes },
  );
}

/** 409 `patient-indisponible` : le patient a déjà un RDV qui chevauche ce créneau (sans donnée patient ni médecin). */
export function patientIndisponible(): Response {
  return probleme(
    409,
    "Patient déjà attendu",
    "Ce patient a déjà un rendez-vous qui chevauche ce créneau.",
    undefined,
    TYPES_PROBLEME.patientIndisponible,
  );
}

/** 422 `creneau-invalide` : le créneau ne peut pas être réservé (règle dans `raison`, lib/regles-creneau.ts). */
export function creneauInvalide(raison: RaisonRefus): Response {
  return probleme(422, "Créneau impossible", MESSAGES_REFUS[raison], undefined, TYPES_PROBLEME.creneauInvalide, { raison });
}

/** Libellé d'un créneau dans le journal : « mar. 8 déc. 10h00 ». */
export function libelleCreneau(debut: string): string {
  return `${formatJourCourt(debut)} ${formatHeure(debut)}`;
}

/** 400 avec un message par champ (`errors`), au format ProblemDetails. */
export function demandeInvalide(erreurs: Record<string, string>): Response {
  const errors = Object.fromEntries(Object.entries(erreurs).map(([champ, message]) => [champ, [message]]));
  return probleme(400, "Requête invalide", Object.values(erreurs).join(" "), undefined, "about:blank", { errors });
}

/**
 * Démo : contrôles du créneau demandé, communs à la création et à la reprogrammation (docs/api/regles-rendez-vous.md,
 * § 12 et 13), dans cet ordre : 422 `creneau-invalide` (lib/regles-creneau.ts), 409 `creneau-pris` avec les 3 prochains
 * créneaux libres (et une ligne « Conflit de créneau » au journal), 409 `patient-indisponible`.
 * `saufId` : le RDV déplacé, qui ne s'occupe pas lui-même. Renvoie la fin du créneau, ou la réponse d'erreur.
 */
export function controlerCreneauDemo(
  session: SessionUtilisateur,
  maintenant: Date,
  { medecin, patientId, debut, saufId }: { medecin: Medecin; patientId: string; debut: string; saufId?: string },
): { fin: string } | Response {
  const raison = refusCreneau(medecin, debut, maintenant);
  if (raison) return creneauInvalide(raison);
  const fin = finCreneau(medecin, debut);
  const tous = lireTousRendezVous();
  if (rdvSurCreneau(medecin.id, debut, fin, tous, saufId)) {
    ajouterAudit({
      date: maintenant.toISOString(),
      utilisateur: { id: session.id, nomComplet: session.nomComplet, role: session.role },
      type: "Conflit",
      action: "Conflit de créneau",
      entite: { type: "RendezVous", id: saufId ?? null, libelle: `${libelleCreneau(debut)} déjà pris · ${nomMedecin(medecin)}` },
    });
    // Propositions : le RDV déplacé garde son créneau actuel tant qu'il n'est pas déplacé (jamais proposé).
    return creneauPris(prochainsCreneauxLibres(medecin, debut, tous, maintenant));
  }
  if (rdvDuPatientSurCreneau(patientId, debut, fin, tous, saufId)) return patientIndisponible();
  return { fin };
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
    entite: { type: "RendezVous", id: rdv.id, libelle: `${nomPatient(rdv.patient)} · ${libelleCreneau(rdv.debut)}` },
    changements,
  });
}

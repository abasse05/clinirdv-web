import { formatHeure, formatJourCourt, nomPatient } from "@/lib/format";
import { jourIso } from "@/lib/horloge";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { delaiDemo } from "@/lib/server/demo/delai";
import { ajouterAudit, lireRendezVousParId, modifierRendezVous } from "@/lib/server/demo/magasin";
import { aujourdhuiServeur, maintenantServeur } from "@/lib/server/horloge";
import { etag, lireIfMatch, probleme, protegerRoute, reponseJson } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import { TYPES_PROBLEME, type RendezVous, type SessionUtilisateur } from "@/lib/types";

const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Paramètres du segment dynamique (type explicite : ne dépend pas des types générés par next dev/build). */
type Contexte = { params: Promise<{ id: string }> };

/**
 * Arrivée du patient en salle d'attente (Secrétaire, Admin).
 *   POST   /api/rendez-vous/{id}/arrivee   → note l'arrivée (`arriveLe` = maintenant)
 *   DELETE /api/rendez-vous/{id}/arrivee   → la retire (`arriveLe` = null), pour « Annuler »
 * Aucun corps : la version attendue passe dans `If-Match: "<version>"`.
 * 200 : le RendezVous à jour, en-tête `ETag` = nouvelle version.
 * 400 : id ou If-Match invalide. 401, 403 (Médecin, origine). 404. 409 `version-perimee` ou `etat-incompatible`.
 * Règles côté API .NET : docs/api/regles-rendez-vous.md (§ 6 et 7).
 */
export function POST(request: Request, ctx: Contexte) {
  return traiter(request, ctx, true);
}

export function DELETE(request: Request, ctx: Contexte) {
  return traiter(request, ctx, false);
}

async function traiter(request: Request, ctx: Contexte, arrivee: boolean) {
  const garde = await protegerRoute(request, { roles: ["Secretaire", "Admin"] });
  if (garde instanceof Response) return garde;

  const { id } = await ctx.params;
  if (!RE_ID.test(id)) return probleme(400, "Requête invalide", "Identifiant de rendez-vous invalide.");
  const version = lireIfMatch(request);
  if (version instanceof Response) return version;

  if (!modeDemoActif()) return relayerVersApi(request, `/rendez-vous/${id}/arrivee`);

  await delaiDemo();
  const rdv = lireRendezVousParId(id);
  if (!rdv) return probleme(404, "Rendez-vous introuvable", "Ce rendez-vous n’existe pas.");

  // If-Match est une précondition : elle passe avant les règles métier (RFC 9110, § 13.2.2).
  if (rdv.version !== version) return versionPerimee();
  const refus = refusMetier(rdv, arrivee);
  if (refus) return probleme(409, "Action impossible", refus, undefined, TYPES_PROBLEME.etatIncompatible);

  const maintenant = maintenantServeur();
  const resultat = modifierRendezVous(id, version, { arriveLe: arrivee ? maintenant.toISOString() : null });
  if (!resultat.ok) {
    return resultat.raison === "version" ? versionPerimee() : probleme(404, "Rendez-vous introuvable", "Ce rendez-vous n’existe pas.");
  }

  journaliser(garde, rdv, resultat.rdv, arrivee, maintenant);
  return reponseJson(resultat.rdv, 200, { ETag: etag(resultat.rdv.version) });
}

/** Motif de refus (409 `etat-incompatible`), sans donnée patient, ou `null` si l'action est permise. */
function refusMetier(rdv: RendezVous, arrivee: boolean): string | null {
  if (rdv.statut !== "Planifie") {
    return arrivee
      ? "Seul un rendez-vous planifié peut être marqué comme arrivé."
      : "Ce rendez-vous n’est plus planifié : son arrivée ne peut plus être annulée.";
  }
  if (jourIso(new Date(rdv.debut)) !== aujourdhuiServeur()) {
    return "L’arrivée d’un patient ne se note que le jour de son rendez-vous.";
  }
  if (arrivee && rdv.arriveLe) return "Ce patient est déjà en salle d’attente.";
  if (!arrivee && !rdv.arriveLe) return "L’arrivée de ce patient n’est pas enregistrée.";
  return null;
}

function versionPerimee(): Response {
  return probleme(
    409,
    "Version périmée",
    "Ce rendez-vous vient d’être modifié sur un autre poste.",
    undefined,
    TYPES_PROBLEME.versionPerimee,
  );
}

function journaliser(session: SessionUtilisateur, avant: RendezVous, apres: RendezVous, arrivee: boolean, maintenant: Date) {
  ajouterAudit({
    date: maintenant.toISOString(),
    utilisateur: { id: session.id, nomComplet: session.nomComplet, role: session.role },
    type: "Modification",
    action: arrivee ? "Arrivée du patient" : "Arrivée annulée",
    entite: {
      type: "RendezVous",
      id: avant.id,
      libelle: `${nomPatient(avant.patient)} · ${formatJourCourt(avant.debut)} ${formatHeure(avant.debut)}`,
    },
    changements: [
      {
        champ: "arriveLe",
        libelle: "Arrivée",
        avant: avant.arriveLe ? formatHeure(avant.arriveLe) : null,
        apres: apres.arriveLe ? formatHeure(apres.arriveLe) : null,
      },
    ],
  });
}

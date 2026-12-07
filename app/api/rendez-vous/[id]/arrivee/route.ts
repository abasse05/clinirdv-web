import { formatHeure } from "@/lib/format";
import { jourIso } from "@/lib/horloge";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { modifierRendezVous } from "@/lib/server/demo/magasin";
import { aujourdhuiServeur, maintenantServeur } from "@/lib/server/horloge";
import { etag, refus, reponseJson, versionPerimee } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import { chargerRdvDemo, entreeModificationRdv, journaliserRdv, rdvIntrouvable, type ContexteId } from "@/lib/server/rendez-vous";
import type { RaisonRefus, RendezVous } from "@/lib/types";

/**
 * Arrivée du patient en salle d'attente (Secrétaire, Admin).
 *   POST   /api/rendez-vous/{id}/arrivee   → note l'arrivée (`arriveLe` = maintenant)
 *   DELETE /api/rendez-vous/{id}/arrivee   → la retire (`arriveLe` = null), pour « Annuler »
 * Aucun corps : la version attendue passe dans `If-Match: "<version>"`.
 * 200 : le RendezVous à jour, en-tête `ETag` = nouvelle version.
 * 400 : id ou If-Match invalide. 401, 403 (Médecin, origine). 404. 409 `version-perimee`, ou `etat-incompatible`
 * avec `raison` (`statut-non-planifie`, `pas-aujourdhui`, `deja-arrive`, `non-arrive`).
 * Règles côté API .NET : docs/api/regles-rendez-vous.md (§ 6 et 7).
 */
export function POST(request: Request, ctx: ContexteId) {
  return traiter(request, ctx, true);
}

export function DELETE(request: Request, ctx: ContexteId) {
  return traiter(request, ctx, false);
}

async function traiter(request: Request, ctx: ContexteId, arrivee: boolean) {
  const entree = await entreeModificationRdv(request, ctx, ["Secretaire", "Admin"]);
  if (entree instanceof Response) return entree;
  const { session, id, version } = entree;

  if (!modeDemoActif()) return relayerVersApi(request, `/rendez-vous/${id}/arrivee`);

  const rdv = await chargerRdvDemo(session, id, version);
  if (rdv instanceof Response) return rdv;
  const raison = refusArrivee(rdv, arrivee);
  if (raison) return refus(raison);

  const maintenant = maintenantServeur();
  const resultat = modifierRendezVous(id, version, { arriveLe: arrivee ? maintenant.toISOString() : null });
  if (!resultat.ok) return resultat.raison === "version" ? versionPerimee() : rdvIntrouvable();

  journaliserRdv(session, maintenant, rdv, "Modification", arrivee ? "Arrivée du patient" : "Arrivée annulée", [
    {
      champ: "arriveLe",
      libelle: "Arrivée",
      avant: rdv.arriveLe ? formatHeure(rdv.arriveLe) : null,
      apres: resultat.rdv.arriveLe ? formatHeure(resultat.rdv.arriveLe) : null,
    },
  ]);
  return reponseJson(resultat.rdv, 200, { ETag: etag(resultat.rdv.version) });
}

/** Raison du refus (409 `etat-incompatible`), ou `null` si l'action est permise. */
function refusArrivee(rdv: RendezVous, arrivee: boolean): RaisonRefus | null {
  if (rdv.statut !== "Planifie") return "statut-non-planifie";
  if (jourIso(new Date(rdv.debut)) !== aujourdhuiServeur()) return "pas-aujourdhui";
  if (arrivee && rdv.arriveLe) return "deja-arrive";
  if (!arrivee && !rdv.arriveLe) return "non-arrive";
  return null;
}

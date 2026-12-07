import { refusStatut } from "@/lib/regles-rdv";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { enregistrerChangementStatut, modifierRendezVous } from "@/lib/server/demo/magasin";
import { maintenantServeur } from "@/lib/server/horloge";
import { etag, lireCorpsJson, probleme, refus, reponseJson, versionPerimee } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import { ROLES_STATUT, chargerRdvDemo, entreeModificationRdv, journaliserRdv, rdvIntrouvable, type ContexteId } from "@/lib/server/rendez-vous";
import { STATUT_LIBELLES } from "@/lib/types";

/**
 * POST /api/rendez-vous/{id}/statut   { "statut": "Honore" | "Absent" }   If-Match: "<version>"
 * Médecin (ses RDV), Secrétaire, Admin.
 * 200 : le RendezVous à jour, en-tête `ETag`. 400 : id, If-Match ou corps invalide. 401, 403 (rôle, origine,
 * RDV d'un confrère). 404. 409 `version-perimee`, ou `etat-incompatible` avec `raison`
 * (`statut-non-planifie`, `pas-commence`, `patient-arrive`).
 * Règles côté API .NET : docs/api/regles-rendez-vous.md (§ 6 et 8).
 */
export async function POST(request: Request, ctx: ContexteId) {
  const entree = await entreeModificationRdv(request, ctx, ROLES_STATUT);
  if (entree instanceof Response) return entree;
  const { session, id, version } = entree;

  // Corps lu sur une copie : la requête d'origine reste intacte pour le relais.
  const corps = await lireCorpsJson(request.clone());
  if (corps instanceof Response) return corps;
  const statut = corps.statut;
  if (statut !== "Honore" && statut !== "Absent") {
    return probleme(400, "Requête invalide", "« statut » doit valoir « Honore » ou « Absent ». Une annulation passe par /annulation.");
  }

  if (!modeDemoActif()) return relayerVersApi(request, `/rendez-vous/${id}/statut`);

  const rdv = await chargerRdvDemo(session, id, version);
  if (rdv instanceof Response) return rdv;
  const maintenant = maintenantServeur();
  const raison = refusStatut(rdv, statut, maintenant);
  if (raison) return refus(raison);

  const resultat = modifierRendezVous(id, version, { statut });
  if (!resultat.ok) return resultat.raison === "version" ? versionPerimee() : rdvIntrouvable();

  enregistrerChangementStatut(id, {
    auteurId: session.id,
    faitLe: Date.now(),
    versionApres: resultat.rdv.version,
    avant: { statut: rdv.statut, motifAnnulation: rdv.motifAnnulation ?? null, commentaireAnnulation: rdv.commentaireAnnulation ?? null },
  });
  journaliserRdv(session, maintenant, rdv, "Modification", `Statut → ${STATUT_LIBELLES[statut]}`, [
    { champ: "statut", libelle: "Statut", avant: STATUT_LIBELLES[rdv.statut], apres: STATUT_LIBELLES[statut] },
  ]);
  return reponseJson(resultat.rdv, 200, { ETag: etag(resultat.rdv.version) });
}

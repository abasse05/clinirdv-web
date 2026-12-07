import { DELAI_RESTAURATION_MS } from "@/lib/regles-rdv";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { creneauOccupe, lireChangementStatut, modifierRendezVous, oublierChangementStatut } from "@/lib/server/demo/magasin";
import { maintenantServeur } from "@/lib/server/horloge";
import { etag, refus, reponseJson, versionPerimee } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import { ROLES_STATUT, chargerRdvDemo, entreeModificationRdv, journaliserRdv, rdvIntrouvable, type ContexteId } from "@/lib/server/rendez-vous";
import { MOTIF_ANNULATION_LIBELLES, STATUT_LIBELLES, type ChangementChamp } from "@/lib/types";

/**
 * POST /api/rendez-vous/{id}/restauration   If-Match: "<version renvoyée par le changement>"   (aucun corps)
 * « Annuler » du toast : remet le statut (et le motif d'annulation) d'avant le dernier changement de statut.
 * Seul l'auteur du changement, dans les 5 minutes (temps réel du serveur), une seule fois.
 * Médecin (ses RDV), Secrétaire, Admin.
 * 200 : le RendezVous restauré, en-tête `ETag`. 400, 401, 403, 404. 409 `version-perimee`, ou `etat-incompatible`
 * avec `raison` (`aucun-changement`, `restauration-autre-auteur`, `restauration-expiree`, `creneau-repris`).
 * Règles côté API .NET : docs/api/regles-rendez-vous.md (§ 6 et 10).
 */
export async function POST(request: Request, ctx: ContexteId) {
  const entree = await entreeModificationRdv(request, ctx, ROLES_STATUT);
  if (entree instanceof Response) return entree;
  const { session, id, version } = entree;

  if (!modeDemoActif()) return relayerVersApi(request, `/rendez-vous/${id}/restauration`);

  const rdv = await chargerRdvDemo(session, id, version);
  if (rdv instanceof Response) return rdv;

  const changement = lireChangementStatut(id);
  if (!changement || rdv.statut === "Planifie" || changement.versionApres !== rdv.version) return refus("aucun-changement");
  if (changement.auteurId !== session.id) return refus("restauration-autre-auteur");
  if (Date.now() - changement.faitLe > DELAI_RESTAURATION_MS) return refus("restauration-expiree");
  if (rdv.statut === "Annule" && creneauOccupe(rdv.medecin.id, rdv.debut, rdv.id)) return refus("creneau-repris");

  const { avant } = changement;
  const resultat = modifierRendezVous(id, version, {
    statut: avant.statut,
    motifAnnulation: avant.motifAnnulation,
    commentaireAnnulation: avant.commentaireAnnulation,
  });
  if (!resultat.ok) return resultat.raison === "version" ? versionPerimee() : rdvIntrouvable();
  oublierChangementStatut(id);

  const changements: ChangementChamp[] = [
    { champ: "statut", libelle: "Statut", avant: STATUT_LIBELLES[rdv.statut], apres: STATUT_LIBELLES[avant.statut] },
  ];
  if (rdv.statut === "Annule") {
    changements.push(
      {
        champ: "motifAnnulation",
        libelle: "Motif d’annulation",
        avant: rdv.motifAnnulation ? MOTIF_ANNULATION_LIBELLES[rdv.motifAnnulation] : null,
        apres: avant.motifAnnulation ? MOTIF_ANNULATION_LIBELLES[avant.motifAnnulation] : null,
      },
      { champ: "commentaireAnnulation", libelle: "Commentaire", avant: rdv.commentaireAnnulation ?? null, apres: avant.commentaireAnnulation },
    );
  }
  journaliserRdv(session, maintenantServeur(), rdv, "Modification", "Changement de statut annulé", changements);
  return reponseJson(resultat.rdv, 200, { ETag: etag(resultat.rdv.version) });
}

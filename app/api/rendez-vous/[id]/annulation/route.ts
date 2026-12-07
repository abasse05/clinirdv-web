import { refusAnnulation } from "@/lib/regles-rdv";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { enregistrerChangementStatut, modifierRendezVous } from "@/lib/server/demo/magasin";
import { maintenantServeur } from "@/lib/server/horloge";
import { etag, lireCorpsJson, probleme, refus, reponseJson, versionPerimee } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import { ROLES_STATUT, chargerRdvDemo, entreeModificationRdv, journaliserRdv, rdvIntrouvable, type ContexteId } from "@/lib/server/rendez-vous";
import {
  COMMENTAIRE_ANNULATION_MAX,
  MOTIFS_ANNULATION,
  MOTIF_ANNULATION_LIBELLES,
  STATUT_LIBELLES,
  type AnnulerRendezVous,
  type MotifAnnulation,
} from "@/lib/types";

/**
 * POST /api/rendez-vous/{id}/annulation   { motif, commentaire?, prevenirPatient? }   If-Match: "<version>"
 * Médecin (ses RDV), Secrétaire, Admin. Motif obligatoire (MOTIFS_ANNULATION), commentaire de 250 caractères au plus.
 * `prevenirPatient` est enregistré et journalisé ; en démo, aucun SMS n'est envoyé (l'API le fera, en différé).
 * 200 : le RendezVous annulé, en-tête `ETag`. 400, 401, 403, 404. 409 `version-perimee`, ou `etat-incompatible`
 * avec `raison` (`statut-non-planifie`, `rdv-termine`, `patient-arrive`).
 * Règles côté API .NET : docs/api/regles-rendez-vous.md (§ 6 et 9).
 */
export async function POST(request: Request, ctx: ContexteId) {
  const entree = await entreeModificationRdv(request, ctx, ROLES_STATUT);
  if (entree instanceof Response) return entree;
  const { session, id, version } = entree;

  const corps = await lireCorpsJson(request.clone());
  if (corps instanceof Response) return corps;
  const demande = lireDemande(corps);
  if (demande instanceof Response) return demande;

  if (!modeDemoActif()) return relayerVersApi(request, `/rendez-vous/${id}/annulation`);

  const rdv = await chargerRdvDemo(session, id, version);
  if (rdv instanceof Response) return rdv;
  const maintenant = maintenantServeur();
  const raison = refusAnnulation(rdv, maintenant);
  if (raison) return refus(raison);

  const resultat = modifierRendezVous(id, version, {
    statut: "Annule",
    motifAnnulation: demande.motif,
    commentaireAnnulation: demande.commentaire ?? null,
  });
  if (!resultat.ok) return resultat.raison === "version" ? versionPerimee() : rdvIntrouvable();

  enregistrerChangementStatut(id, {
    auteurId: session.id,
    faitLe: Date.now(),
    versionApres: resultat.rdv.version,
    avant: { statut: rdv.statut, motifAnnulation: rdv.motifAnnulation ?? null, commentaireAnnulation: rdv.commentaireAnnulation ?? null },
  });
  journaliserRdv(session, maintenant, rdv, "Annulation", "Annulation du RDV", [
    { champ: "statut", libelle: "Statut", avant: STATUT_LIBELLES[rdv.statut], apres: STATUT_LIBELLES.Annule },
    { champ: "motifAnnulation", libelle: "Motif d’annulation", avant: null, apres: MOTIF_ANNULATION_LIBELLES[demande.motif] },
    { champ: "commentaireAnnulation", libelle: "Commentaire", avant: null, apres: demande.commentaire ?? null },
    { champ: "prevenirPatient", libelle: "SMS au patient demandé", avant: null, apres: demande.prevenirPatient ? "Oui" : "Non" },
  ]);
  return reponseJson(resultat.rdv, 200, { ETag: etag(resultat.rdv.version) });
}

/** Valide le corps : motif connu, commentaire facultatif (chaîne de 250 caractères au plus, vide → null), booléen. */
function lireDemande(corps: Record<string, unknown>): AnnulerRendezVous | Response {
  const { motif, commentaire, prevenirPatient } = corps;
  if (typeof motif !== "string" || !(MOTIFS_ANNULATION as readonly string[]).includes(motif)) {
    return probleme(400, "Requête invalide", "Le motif d’annulation est obligatoire et doit faire partie de la liste.");
  }
  if (commentaire !== undefined && commentaire !== null && typeof commentaire !== "string") {
    return probleme(400, "Requête invalide", "Le commentaire doit être un texte.");
  }
  const texte = typeof commentaire === "string" ? commentaire.trim() : "";
  if (texte.length > COMMENTAIRE_ANNULATION_MAX) {
    return probleme(400, "Requête invalide", `Le commentaire ne doit pas dépasser ${COMMENTAIRE_ANNULATION_MAX} caractères.`);
  }
  if (prevenirPatient !== undefined && typeof prevenirPatient !== "boolean") {
    return probleme(400, "Requête invalide", "« prevenirPatient » doit valoir true ou false.");
  }
  return { motif: motif as MotifAnnulation, commentaire: texte || null, prevenirPatient: prevenirPatient === true };
}

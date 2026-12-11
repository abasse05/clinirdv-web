import { formatJourCourt, formatPlage } from "@/lib/format";
import { lireDemandeReprogrammation } from "@/lib/prise-rdv";
import { refusReprogrammation } from "@/lib/regles-rdv";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { lireMedecins, modifierRendezVous } from "@/lib/server/demo/magasin";
import { maintenantServeur } from "@/lib/server/horloge";
import { etag, lireCorpsJson, refus, reponseJson, versionPerimee } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import {
  ROLES_PRISE_RDV,
  chargerRdvDemo,
  controlerCreneauDemo,
  creneauInvalide,
  demandeInvalide,
  entreeModificationRdv,
  journaliserRdv,
  rdvIntrouvable,
  type ContexteId,
} from "@/lib/server/rendez-vous";

/**
 * PATCH /api/rendez-vous/{id}/creneau   { debut }   If-Match: "<version>"
 * Reprogrammation : déplace le même RDV (même id, même médecin, même patient, même motif) sur un autre créneau.
 * Secrétaire et Admin. RDV planifié, pas encore commencé, patient pas en salle d'attente ; nouveau créneau soumis aux
 * mêmes contrôles que la création (le RDV lui-même ne s'occupe pas).
 * 200 : le RendezVous déplacé, en-tête `ETag`. 400, 401, 403, 404. 409 `version-perimee` ; 409 `etat-incompatible`
 * (`statut-non-planifie`, `rdv-commence`, `patient-arrive`) ; 422 `creneau-invalide` (dont `creneau-identique`) ;
 * 409 `creneau-pris` avec `creneauxProposes` ; 409 `patient-indisponible`.
 * Règles côté API .NET : docs/api/regles-rendez-vous.md (§ 6 et 13).
 */
export async function PATCH(request: Request, ctx: ContexteId) {
  const entree = await entreeModificationRdv(request, ctx, ROLES_PRISE_RDV);
  if (entree instanceof Response) return entree;
  const { session, id, version } = entree;

  const corps = await lireCorpsJson(request.clone());
  if (corps instanceof Response) return corps;
  const lecture = lireDemandeReprogrammation(corps);
  if (!lecture.ok) return demandeInvalide(lecture.erreurs);
  const { debut } = lecture.valeur;

  if (!modeDemoActif()) return relayerVersApi(request, `/rendez-vous/${id}/creneau`);

  const rdv = await chargerRdvDemo(session, id, version);
  if (rdv instanceof Response) return rdv;
  const maintenant = maintenantServeur();
  const raison = refusReprogrammation(rdv, maintenant);
  if (raison) return refus(raison);
  if (Date.parse(debut) === Date.parse(rdv.debut)) return creneauInvalide("creneau-identique");

  const medecin = lireMedecins().find((m) => m.id === rdv.medecin.id);
  if (!medecin) return creneauInvalide("medecin-inactif");
  const controle = controlerCreneauDemo(session, maintenant, { medecin, patientId: rdv.patient.id, debut, saufId: rdv.id });
  if (controle instanceof Response) return controle;

  const resultat = modifierRendezVous(id, version, { debut, fin: controle.fin });
  if (!resultat.ok) return resultat.raison === "version" ? versionPerimee() : rdvIntrouvable();

  journaliserRdv(session, maintenant, resultat.rdv, "Modification", "Reprogrammation de RDV", [
    {
      champ: "creneau",
      libelle: "Créneau",
      avant: `${formatJourCourt(rdv.debut)} ${formatPlage(rdv.debut, rdv.fin)}`,
      apres: `${formatJourCourt(resultat.rdv.debut)} ${formatPlage(resultat.rdv.debut, resultat.rdv.fin)}`,
    },
  ]);
  return reponseJson(resultat.rdv, 200, { ETag: etag(resultat.rdv.version) });
}

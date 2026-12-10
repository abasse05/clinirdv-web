import { detecterDoublons, diffPatient, doitControlerDoublons, donneesDe, doublonsConfirmes, lireDoublonsConfirmes, validerModification } from "@/lib/patients";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { delaiDemo } from "@/lib/server/demo/delai";
import { perimetrePatient } from "@/lib/server/demo/droits";
import { lirePatientParId, lirePatients, modifierPatient } from "@/lib/server/demo/magasin";
import { maintenantServeur } from "@/lib/server/horloge";
import { etag, lireCorpsJson, lireIfMatch, probleme, protegerRoute, reponseJson, versionPerimee } from "@/lib/server/http";
import { ROLES_EDITION_PATIENT, doublonPossible, journaliserPatient, patientIntrouvable, saisieInvalide } from "@/lib/server/patients";
import { relayerVersApi } from "@/lib/server/relais-api";
import { RE_ID, type ContexteId } from "@/lib/server/rendez-vous";

const PATIENT_MODIFIE = "Ce dossier vient d’être modifié sur un autre poste.";

/**
 * GET /api/patients/{id} → Patient, en-tête `ETag` (version à renvoyer dans `If-Match` pour le modifier).
 * Tous les rôles. Médecin : seulement un patient qui a au moins un RDV avec lui (sinon 403).
 * 400 : id invalide. 401. 404. Lecture non journalisée. Règles côté API .NET : docs/api/regles-patients.md (§ 2).
 */
export async function GET(request: Request, ctx: ContexteId) {
  const garde = await protegerRoute(request);
  if (garde instanceof Response) return garde;
  const { id } = await ctx.params;
  if (!RE_ID.test(id)) return probleme(400, "Requête invalide", "Identifiant de patient invalide.");

  if (!modeDemoActif()) return relayerVersApi(request, `/patients/${id}`);

  await delaiDemo();
  const patient = lirePatientParId(id);
  if (!patient) return patientIntrouvable();
  const perimetre = perimetrePatient(garde, id);
  if (perimetre instanceof Response) return perimetre;
  return reponseJson(patient, 200, { ETag: etag(patient.version) });
}

/**
 * PATCH /api/patients/{id}   ModifierPatient (champs modifiés seulement, `doublonsConfirmes?`)   If-Match: "<version>"
 * Secrétaire, Admin. 200 : le Patient à jour, en-tête `ETag` (inchangé si aucun champ ne change : rien n'est journalisé).
 * Ordre des contrôles (docs/api/regles-rendez-vous.md, § 6) : 401/403 (rôle, origine) → 400 (id, If-Match, corps,
 * `errors` par champ) → 404 → 409 `version-perimee` → 409 `doublon-possible` (seulement si le téléphone, le nom,
 * les prénoms ou la date de naissance changent ; le patient lui-même est exclu) → modification journalisée.
 * Règles côté API .NET : docs/api/regles-patients.md (§ 4 et 5).
 */
export async function PATCH(request: Request, ctx: ContexteId) {
  const garde = await protegerRoute(request, { roles: ROLES_EDITION_PATIENT });
  if (garde instanceof Response) return garde;
  const { id } = await ctx.params;
  if (!RE_ID.test(id)) return probleme(400, "Requête invalide", "Identifiant de patient invalide.");
  const version = lireIfMatch(request);
  if (version instanceof Response) return version;

  const corps = await lireCorpsJson(request.clone());
  if (corps instanceof Response) return corps;
  const confirmes = lireDoublonsConfirmes(corps.doublonsConfirmes);
  if (confirmes === null) return probleme(400, "Requête invalide", "« doublonsConfirmes » doit être une liste d’identifiants de patients.");
  const maintenant = maintenantServeur();
  const saisie = validerModification(corps, maintenant);
  if (!saisie.ok) return saisieInvalide(saisie.erreurs);
  if (Object.keys(saisie.patch).length === 0) {
    return probleme(400, "Requête invalide", "Aucun champ à modifier : nom, prenoms, sexe, dateNaissance, telephone ou adresse.");
  }

  if (!modeDemoActif()) return relayerVersApi(request, `/patients/${id}`);

  await delaiDemo();
  const actuel = lirePatientParId(id);
  if (!actuel) return patientIntrouvable();
  // If-Match est une précondition : elle passe avant les règles métier (RFC 9110, § 13.2.2).
  if (actuel.version !== version) return versionPerimee(PATIENT_MODIFIE);

  const avant = donneesDe(actuel);
  const apres = { ...avant, ...saisie.patch };
  const doublons = doitControlerDoublons(avant, apres) ? detecterDoublons(apres, lirePatients(), id) : [];
  if (!doublonsConfirmes(doublons, confirmes)) return doublonPossible(doublons);

  const { changements, inchanges } = diffPatient(avant, apres);
  if (changements.length === 0) return reponseJson(actuel, 200, { ETag: etag(actuel.version) });

  const resultat = modifierPatient(id, version, apres);
  if (!resultat.ok) return resultat.raison === "version" ? versionPerimee(PATIENT_MODIFIE) : patientIntrouvable();
  journaliserPatient(garde, maintenant, resultat.patient, "Modification", changements, inchanges, doublons);
  return reponseJson(resultat.patient, 200, { ETag: etag(resultat.patient.version) });
}

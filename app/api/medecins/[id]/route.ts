import { diffMedecin, donneesMedecinDe, lireRdvConfirmes, nouveauxAReprogrammer, reprogrammationConfirmee, validerMedecin } from "@/lib/medecins";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { delaiDemo } from "@/lib/server/demo/delai";
import { accesRefuse, medecinDeSession } from "@/lib/server/demo/droits";
import { lireMedecinParId, lireTousRendezVous, modifierMedecin } from "@/lib/server/demo/magasin";
import { maintenantServeur } from "@/lib/server/horloge";
import { etag, lireCorpsJson, lireIfMatch, probleme, protegerRoute, reponseJson, versionPerimee } from "@/lib/server/http";
import { MEDECIN_MODIFIE, journaliserMedecin, medecinIntrouvable, rdvAReprogrammerProbleme, saisieMedecinInvalide } from "@/lib/server/medecins";
import { relayerVersApi } from "@/lib/server/relais-api";
import { RE_ID, type ContexteId } from "@/lib/server/rendez-vous";

/**
 * GET /api/medecins/{id} → Medecin, en-tête `ETag`. Secrétaire et Admin ; Médecin : sa propre fiche (sinon 403).
 * 400 : id invalide. 401. 404. Règles côté API .NET : docs/api/regles-medecins.md (§ 1 et 2).
 */
export async function GET(request: Request, ctx: ContexteId) {
  const garde = await protegerRoute(request);
  if (garde instanceof Response) return garde;
  const { id } = await ctx.params;
  if (!RE_ID.test(id)) return probleme(400, "Requête invalide", "Identifiant de médecin invalide.");

  if (!modeDemoActif()) return relayerVersApi(request, `/medecins/${id}`);

  await delaiDemo();
  const medecin = lireMedecinParId(id);
  if (!medecin) return medecinIntrouvable();
  if (garde.role === "Medecin" && medecinDeSession(garde)?.id !== id) return accesRefuse();
  return reponseJson(medecin, 200, { ETag: etag(medecin.version) });
}

/**
 * PATCH /api/medecins/{id}   EnregistrerMedecin (fiche complète, `rdvConfirmes?`)   If-Match: "<version>"
 * Admin. 200 : la fiche à jour, en-tête `ETag` (inchangée si rien ne change : rien n'est journalisé).
 * Ordre des contrôles : 401/403 (rôle, origine) → 400 (id, If-Match, corps, `rdvConfirmes`, `errors` par champ)
 * → 404 → 409 `version-perimee` → 409 `rdv-a-reprogrammer` (RDV planifiés à venir qui sortiraient des horaires,
 * ou tous si le médecin devient inactif, sauf s'ils sont tous dans `rdvConfirmes`) → modification journalisée.
 * Aucun RDV n'est jamais annulé ni déplacé. Règles côté API .NET : docs/api/regles-medecins.md (§ 5 et 6).
 */
export async function PATCH(request: Request, ctx: ContexteId) {
  const garde = await protegerRoute(request, { roles: ["Admin"] });
  if (garde instanceof Response) return garde;
  const { id } = await ctx.params;
  if (!RE_ID.test(id)) return probleme(400, "Requête invalide", "Identifiant de médecin invalide.");
  const version = lireIfMatch(request);
  if (version instanceof Response) return version;

  const corps = await lireCorpsJson(request.clone());
  if (corps instanceof Response) return corps;
  const confirmes = lireRdvConfirmes(corps.rdvConfirmes);
  if (confirmes === null) return probleme(400, "Requête invalide", "« rdvConfirmes » doit être une liste d’identifiants de rendez-vous.");
  const maintenant = maintenantServeur();
  const saisie = validerMedecin(corps, maintenant);
  if (!saisie.ok) return saisieMedecinInvalide(saisie.erreurs);

  if (!modeDemoActif()) return relayerVersApi(request, `/medecins/${id}`);

  await delaiDemo();
  const actuel = lireMedecinParId(id);
  if (!actuel) return medecinIntrouvable();
  // If-Match est une précondition : elle passe avant les règles métier (RFC 9110, § 13.2.2).
  if (actuel.version !== version) return versionPerimee(MEDECIN_MODIFIE);

  const apres = { ...actuel, ...saisie.donnees };
  const signales = nouveauxAReprogrammer(actuel, apres, lireTousRendezVous(id), maintenant);
  if (!reprogrammationConfirmee(signales, confirmes)) return rdvAReprogrammerProbleme(signales, actuel.actif && !apres.actif);

  const { changements, inchanges } = diffMedecin(donneesMedecinDe(actuel), saisie.donnees);
  if (changements.length === 0) return reponseJson(actuel, 200, { ETag: etag(actuel.version) });

  const resultat = modifierMedecin(id, version, saisie.donnees);
  if (!resultat.ok) return resultat.raison === "version" ? versionPerimee(MEDECIN_MODIFIE) : medecinIntrouvable();
  journaliserMedecin(garde, maintenant, resultat.medecin, "Modification", changements, inchanges, signales);
  return reponseJson(resultat.medecin, 200, { ETag: etag(resultat.medecin.version) });
}

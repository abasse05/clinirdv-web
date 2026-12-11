import { diffMedecin, validerMedecin } from "@/lib/medecins";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { delaiDemo } from "@/lib/server/demo/delai";
import { accesRefuse, medecinDeSession } from "@/lib/server/demo/droits";
import { creerMedecin, lireMedecins } from "@/lib/server/demo/magasin";
import { maintenantServeur } from "@/lib/server/horloge";
import { etag, lireCorpsJson, protegerRoute, reponseJson } from "@/lib/server/http";
import { journaliserMedecin, saisieMedecinInvalide } from "@/lib/server/medecins";
import { relayerVersApi } from "@/lib/server/relais-api";

/**
 * GET /api/medecins → Medecin[] (actifs et inactifs, avec horaires et version), triés par nom.
 * Secrétaire et Admin : tous. Médecin : sa propre fiche uniquement (horaires, créneaux, pause).
 * Règles côté API .NET : docs/api/regles-medecins.md.
 */
export async function GET(request: Request) {
  const garde = await protegerRoute(request);
  if (garde instanceof Response) return garde;

  if (!modeDemoActif()) return relayerVersApi(request, "/medecins");

  await delaiDemo();
  if (garde.role === "Medecin") {
    const moi = medecinDeSession(garde);
    return moi ? reponseJson([moi]) : accesRefuse();
  }
  return reponseJson(lireMedecins().sort((a, b) => a.nom.localeCompare(b.nom, "fr") || a.prenoms.localeCompare(b.prenoms, "fr")));
}

/**
 * POST /api/medecins   EnregistrerMedecin { nom, prenoms, specialite, dureeCreneau, horaires, actif, motifInactivite?, dateRetour? }
 * Admin. 201 : la fiche créée (sans compte rattaché), en-têtes `ETag` et `Location`. 400 : `errors` par champ.
 * 401, 403 (rôle, origine). Création journalisée. Règles côté API .NET : docs/api/regles-medecins.md (§ 4).
 */
export async function POST(request: Request) {
  const garde = await protegerRoute(request, { roles: ["Admin"] });
  if (garde instanceof Response) return garde;

  const corps = await lireCorpsJson(request.clone());
  if (corps instanceof Response) return corps;
  const maintenant = maintenantServeur();
  const saisie = validerMedecin(corps, maintenant);
  if (!saisie.ok) return saisieMedecinInvalide(saisie.erreurs);

  if (!modeDemoActif()) return relayerVersApi(request, "/medecins");

  await delaiDemo();
  const medecin = creerMedecin(saisie.donnees);
  journaliserMedecin(garde, maintenant, medecin, "Creation", diffMedecin(null, saisie.donnees).changements, []);
  return reponseJson(medecin, 201, { ETag: etag(medecin.version), Location: `/api/medecins/${medecin.id}` });
}

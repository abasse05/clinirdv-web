import { refusProtectionCompte } from "@/lib/comptes";
import { COMPTE_MODIFIE, compteIntrouvable, compteProtege, journaliserCompte } from "@/lib/server/comptes";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { lireCompteParId, lireComptes, reinitialiserMotDePasse } from "@/lib/server/demo/comptes";
import { delaiDemo } from "@/lib/server/demo/delai";
import { maintenantServeur } from "@/lib/server/horloge";
import { etag, lireIfMatch, probleme, protegerRoute, reponseJson, versionPerimee } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import { RE_ID, type ContexteId } from "@/lib/server/rendez-vous";
import type { CompteEtMotDePasse } from "@/lib/types";

/**
 * POST /api/comptes/{id}/reinitialisation   (sans corps)   If-Match: "<version>"
 * Admin. 200 : { compte, motDePasseTemporaire } — nouveau mot de passe temporaire (24 h), renvoyé une seule fois,
 * jamais journalisé ; les sessions du compte sont révoquées ; changement obligatoire à la prochaine connexion.
 * 400, 401, 403, 404, 409 `version-perimee`, 409 `compte-protege` (`soi-meme-reinitialisation`).
 * Règles : docs/api/regles-comptes.md (§ 7).
 */
export async function POST(request: Request, ctx: ContexteId) {
  const garde = await protegerRoute(request, { roles: ["Admin"] });
  if (garde instanceof Response) return garde;
  const { id } = await ctx.params;
  if (!RE_ID.test(id)) return probleme(400, "Requête invalide", "Identifiant de compte invalide.");
  const version = lireIfMatch(request);
  if (version instanceof Response) return version;

  if (!modeDemoActif()) return relayerVersApi(request, `/comptes/${id}/reinitialisation`);

  await delaiDemo();
  const actuel = lireCompteParId(id);
  if (!actuel) return compteIntrouvable();
  if (actuel.version !== version) return versionPerimee(COMPTE_MODIFIE);
  const raison = refusProtectionCompte(garde.id, actuel, { type: "reinitialisation" }, lireComptes());
  if (raison) return compteProtege(raison);

  const resultat = reinitialiserMotDePasse(id, version);
  if (!resultat.ok) return resultat.raison === "version" ? versionPerimee(COMPTE_MODIFIE) : compteIntrouvable();
  journaliserCompte(garde, maintenantServeur(), resultat.compte, "Mot de passe réinitialisé · sessions révoquées");
  const reponse: CompteEtMotDePasse = { compte: resultat.compte, motDePasseTemporaire: resultat.motDePasseTemporaire };
  return reponseJson(reponse, 200, { ETag: etag(resultat.compte.version) });
}

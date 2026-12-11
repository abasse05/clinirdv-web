import { ROLE_COURT, refusProtectionCompte, refusRattachement } from "@/lib/comptes";
import { nomMedecin } from "@/lib/format";
import { COMPTE_MODIFIE, compteIntrouvable, compteProtege, journaliserCompte, rattachementImpossible } from "@/lib/server/comptes";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { lireCompteParId, lireComptes, modifierCompte } from "@/lib/server/demo/comptes";
import { delaiDemo } from "@/lib/server/demo/delai";
import { lireMedecinParId, lireMedecins } from "@/lib/server/demo/magasin";
import { maintenantServeur } from "@/lib/server/horloge";
import { etag, lireCorpsJson, lireIfMatch, probleme, protegerRoute, reponseJson, versionPerimee } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import { RE_ID, type ContexteId } from "@/lib/server/rendez-vous";
import { ROLES, type ChangementChamp, type Role } from "@/lib/types";

/** GET /api/comptes/{id} → Compte, en-tête `ETag`. Admin. 400, 401, 403, 404. */
export async function GET(request: Request, ctx: ContexteId) {
  const garde = await protegerRoute(request, { roles: ["Admin"] });
  if (garde instanceof Response) return garde;
  const { id } = await ctx.params;
  if (!RE_ID.test(id)) return probleme(400, "Requête invalide", "Identifiant de compte invalide.");

  if (!modeDemoActif()) return relayerVersApi(request, `/comptes/${id}`);

  await delaiDemo();
  const compte = lireCompteParId(id);
  return compte ? reponseJson(compte, 200, { ETag: etag(compte.version) }) : compteIntrouvable();
}

type Changement = { role: Role; medecinId: string | null } | { actif: boolean };

/** Corps du PATCH : `{ role, medecinId? }` ou `{ actif }`, jamais les deux ; sinon `null` (400). */
function lireChangement(corps: Record<string, unknown>): Changement | null {
  const aRole = "role" in corps;
  const aActif = "actif" in corps;
  if (aRole === aActif) return null;
  if (aActif) return typeof corps.actif === "boolean" ? { actif: corps.actif } : null;
  if (typeof corps.role !== "string" || !(ROLES as readonly string[]).includes(corps.role)) return null;
  const medecinId = corps.medecinId === undefined || corps.medecinId === null ? null : corps.medecinId;
  if (medecinId !== null && (typeof medecinId !== "string" || !RE_ID.test(medecinId))) return null;
  return { role: corps.role as Role, medecinId };
}

/**
 * PATCH /api/comptes/{id}   { role, medecinId? } | { actif }   If-Match: "<version>"
 * Admin. 200 : le Compte à jour, en-tête `ETag` (inchangé si rien ne change : rien n'est journalisé).
 * Ordre : 401/403 → 400 (id, If-Match, corps) → 404 → 409 `version-perimee` → 409 `compte-protege`
 * (`soi-meme-desactivation`, `soi-meme-role`, `dernier-admin`) → 409 rattachement impossible → modification.
 * Changement de rôle et désactivation révoquent les sessions du compte. Règles : docs/api/regles-comptes.md (§ 4 à 6).
 */
export async function PATCH(request: Request, ctx: ContexteId) {
  const garde = await protegerRoute(request, { roles: ["Admin"] });
  if (garde instanceof Response) return garde;
  const { id } = await ctx.params;
  if (!RE_ID.test(id)) return probleme(400, "Requête invalide", "Identifiant de compte invalide.");
  const version = lireIfMatch(request);
  if (version instanceof Response) return version;
  const corps = await lireCorpsJson(request.clone());
  if (corps instanceof Response) return corps;
  const changement = lireChangement(corps);
  if (!changement) {
    return probleme(400, "Requête invalide", "Corps attendu : { role, medecinId? } (rôle Secretaire, Medecin ou Admin) ou { actif } (booléen).");
  }

  if (!modeDemoActif()) return relayerVersApi(request, `/comptes/${id}`);

  await delaiDemo();
  const actuel = lireCompteParId(id);
  if (!actuel) return compteIntrouvable();
  if (actuel.version !== version) return versionPerimee(COMPTE_MODIFIE);

  const action = "actif" in changement ? ({ type: "actif", actif: changement.actif } as const) : ({ type: "role", role: changement.role } as const);
  const raison = refusProtectionCompte(garde.id, actuel, action, lireComptes());
  if (raison) return compteProtege(raison);

  const maintenant = maintenantServeur();
  let libelle: string;
  const changements: ChangementChamp[] = [];
  if ("actif" in changement) {
    if (changement.actif === actuel.actif) return reponseJson(actuel, 200, { ETag: etag(actuel.version) });
    libelle = changement.actif ? "Compte réactivé" : "Compte désactivé";
    changements.push({ champ: "actif", libelle: "Statut", avant: actuel.actif ? "Actif" : "Désactivé", apres: changement.actif ? "Actif" : "Désactivé" });
  } else {
    const medecinId = changement.role === "Medecin" ? changement.medecinId : null;
    const refus = refusRattachement(changement.role, changement.medecinId, lireMedecins(), actuel.id);
    if (refus) return rattachementImpossible(refus);
    if (changement.role === actuel.role && medecinId === (actuel.medecinId ?? null)) return reponseJson(actuel, 200, { ETag: etag(actuel.version) });
    libelle = changement.role === actuel.role ? "Fiche médecin rattachée" : "Rôle modifié";
    if (changement.role !== actuel.role) changements.push({ champ: "role", libelle: "Rôle", avant: ROLE_COURT[actuel.role], apres: ROLE_COURT[changement.role] });
    const fiche = (fid: string | null | undefined) => (fid ? lireMedecinParId(fid) : null);
    const avantFiche = fiche(actuel.medecinId);
    const apresFiche = fiche(medecinId);
    if ((actuel.medecinId ?? null) !== medecinId) {
      changements.push({ champ: "medecinId", libelle: "Fiche médecin", avant: avantFiche ? nomMedecin(avantFiche) : null, apres: apresFiche ? nomMedecin(apresFiche) : null });
    }
  }

  const resultat = modifierCompte(id, version, changement, maintenant);
  if (!resultat.ok) return resultat.raison === "version" ? versionPerimee(COMPTE_MODIFIE) : compteIntrouvable();
  journaliserCompte(garde, maintenant, resultat.compte, libelle, changements);
  return reponseJson(resultat.compte, 200, { ETag: etag(resultat.compte.version) });
}

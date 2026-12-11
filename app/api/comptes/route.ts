import { comparerComptes, emailPris, refusRattachement, validerCompte, ROLE_COURT } from "@/lib/comptes";
import { nomMedecin } from "@/lib/format";
import { emailDejaPris, journaliserCompte, rattachementImpossible, saisieCompteInvalide } from "@/lib/server/comptes";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { creerCompte, lireComptes } from "@/lib/server/demo/comptes";
import { delaiDemo } from "@/lib/server/demo/delai";
import { lireMedecinParId, lireMedecins } from "@/lib/server/demo/magasin";
import { maintenantServeur } from "@/lib/server/horloge";
import { etag, lireCorpsJson, protegerRoute, reponseJson } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import type { ChangementChamp, CompteEtMotDePasse } from "@/lib/types";


/**
 * GET /api/comptes → Compte[] (jamais de mot de passe ni d'empreinte), actifs d'abord, puis par rôle et par nom.
 * Admin. 401, 403. Les filtres (rôle, désactivés) se font dans l'écran. Règles : docs/api/regles-comptes.md (§ 1).
 */
export async function GET(request: Request) {
  const garde = await protegerRoute(request, { roles: ["Admin"] });
  if (garde instanceof Response) return garde;

  if (!modeDemoActif()) return relayerVersApi(request, "/comptes");

  await delaiDemo();
  return reponseJson(lireComptes().sort(comparerComptes));
}

/**
 * POST /api/comptes   CreerCompte { nomComplet, email, role, medecinId? }
 * Admin. 201 : { compte, motDePasseTemporaire } — le mot de passe temporaire n'est renvoyé qu'ici, une seule fois,
 * jamais journalisé ; changement obligatoire à la première connexion. En-têtes `ETag`, `Location`.
 * 400 : `errors` par champ. 409 `email-pris` (sans tenir compte de la casse). 409 rattachement impossible (fiche
 * inexistante ou déjà rattachée). Création journalisée. Règles : docs/api/regles-comptes.md (§ 2 et 3).
 */
export async function POST(request: Request) {
  const garde = await protegerRoute(request, { roles: ["Admin"] });
  if (garde instanceof Response) return garde;

  const corps = await lireCorpsJson(request.clone());
  if (corps instanceof Response) return corps;
  const saisie = validerCompte(corps);
  if (!saisie.ok) return saisieCompteInvalide(saisie.erreurs);

  if (!modeDemoActif()) return relayerVersApi(request, "/comptes");

  await delaiDemo();
  const { donnees } = saisie;
  if (emailPris(donnees.email, lireComptes())) return emailDejaPris();
  const refus = refusRattachement(donnees.role, donnees.medecinId, lireMedecins());
  if (refus) return rattachementImpossible(refus);

  const maintenant = maintenantServeur();
  const { compte, motDePasseTemporaire } = creerCompte(donnees);
  const fiche = compte.medecinId ? lireMedecinParId(compte.medecinId) : null;
  const changements: ChangementChamp[] = [
    { champ: "nomComplet", libelle: "Nom", avant: null, apres: compte.nomComplet },
    { champ: "email", libelle: "E-mail", avant: null, apres: compte.email },
    { champ: "role", libelle: "Rôle", avant: null, apres: ROLE_COURT[compte.role] },
    ...(fiche ? [{ champ: "medecinId", libelle: "Fiche médecin", avant: null, apres: nomMedecin(fiche) }] : []),
  ];
  journaliserCompte(garde, maintenant, compte, "Compte créé · mot de passe temporaire", changements);
  const reponse: CompteEtMotDePasse = { compte, motDePasseTemporaire };
  return reponseJson(reponse, 201, { ETag: etag(compte.version), Location: `/api/comptes/${compte.id}` });
}

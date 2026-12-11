import { MESSAGE_ACTUEL_INCORRECT, MESSAGE_ACTUEL_REQUIS, MOT_DE_PASSE_MAX, erreurMotDePasse } from "@/lib/mot-de-passe";
import { journaliserCompte } from "@/lib/server/comptes";
import { blocageDemo, echecDemo, modeDemoActif, succesDemo } from "@/lib/server/comptes-demo";
import { changerMotDePasse, lireCompteParId } from "@/lib/server/demo/comptes";
import { delaiDemo } from "@/lib/server/demo/delai";
import { maintenantServeur } from "@/lib/server/horloge";
import { lireCorpsJson, probleme, protegerRoute } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import { renouvelerSession } from "@/lib/server/session";

/** 400 sur un champ (ValidationProblemDetails). */
function refus(champ: "nouveau" | "actuel", message: string): Response {
  return probleme(400, "Mot de passe refusé", message, undefined, "about:blank", { errors: { [champ]: [message] } });
}

/**
 * POST /api/auth/mot-de-passe   { actuel?, nouveau }
 * Tout utilisateur connecté, y compris avec un mot de passe temporaire à changer (seule route permise avec la
 * session et la déconnexion). 204 : mot de passe changé, cookie de session renouvelé, autres sessions révoquées.
 * - Première connexion (mot de passe temporaire) : `actuel` n'est pas demandé.
 * - Changement volontaire (écran Compte) : `actuel` obligatoire et vérifié ; 5 échecs en 15 minutes bloquent
 *   le compte 15 minutes (429 avec `Retry-After`, simulé en démo, compteur partagé avec la connexion).
 * 400 `errors.actuel` : absent ou faux. 400 `errors.nouveau` : 10 caractères minimum, une majuscule, un chiffre,
 * différent du mot de passe actuel. 401, 403 (origine). Changement journalisé, sans aucun mot de passe.
 * Règles : docs/api/regles-auth.md (§ 5).
 */
export async function POST(request: Request) {
  const garde = await protegerRoute(request, { permettreMotDePasseAChanger: true });
  if (garde instanceof Response) return garde;

  const corps = await lireCorpsJson(request.clone());
  if (corps instanceof Response) return corps;
  const { actuel, nouveau } = corps;
  if (actuel !== undefined && (typeof actuel !== "string" || actuel.length > MOT_DE_PASSE_MAX)) return refus("actuel", MESSAGE_ACTUEL_REQUIS);
  if (typeof nouveau !== "string" || nouveau.length > MOT_DE_PASSE_MAX) return refus("nouveau", erreurMotDePasse(typeof nouveau === "string" ? nouveau : "")!);
  const erreur = erreurMotDePasse(nouveau);
  if (erreur) return refus("nouveau", erreur);

  if (!modeDemoActif()) return relayerVersApi(request, "/auth/mot-de-passe");

  await delaiDemo();
  const email = lireCompteParId(garde.id)?.email ?? garde.id;
  const attente = blocageDemo(email);
  if (attente !== null) {
    return probleme(429, "Trop de tentatives", "Trop de tentatives avec un mot de passe actuel incorrect. Réessayez plus tard.", {
      "Retry-After": String(attente),
    });
  }

  const resultat = changerMotDePasse(garde.id, nouveau, { actuel: typeof actuel === "string" ? actuel : undefined });
  if (!resultat.ok) {
    switch (resultat.raison) {
      case "actuel-requis":
        return refus("actuel", MESSAGE_ACTUEL_REQUIS);
      case "actuel-incorrect":
        echecDemo(email);
        return refus("actuel", MESSAGE_ACTUEL_INCORRECT);
      case "identique":
        return refus("nouveau", erreurMotDePasse(nouveau, resultat.temporaire ? { egalAuTemporaire: true } : { egalAActuel: true })!);
      default:
        return probleme(401, "Session expirée", "Votre session a expiré. Reconnectez-vous pour continuer.");
    }
  }
  succesDemo(email);
  await renouvelerSession(garde, resultat.generation);
  journaliserCompte(garde, maintenantServeur(), resultat.compte, "Mot de passe changé par l’utilisateur");
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

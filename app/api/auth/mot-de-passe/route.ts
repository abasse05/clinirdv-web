import { erreurMotDePasse, MOT_DE_PASSE_MAX } from "@/lib/mot-de-passe";
import { journaliserCompte } from "@/lib/server/comptes";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { changerMotDePasse } from "@/lib/server/demo/comptes";
import { delaiDemo } from "@/lib/server/demo/delai";
import { maintenantServeur } from "@/lib/server/horloge";
import { lireCorpsJson, probleme, protegerRoute } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import { renouvelerSession } from "@/lib/server/session";

/** 400 sur le champ `nouveau` (ValidationProblemDetails). */
function refusNouveau(message: string): Response {
  return probleme(400, "Mot de passe refusé", message, undefined, "about:blank", { errors: { nouveau: [message] } });
}

/**
 * POST /api/auth/mot-de-passe   { nouveau }
 * Tout utilisateur connecté, y compris avec un mot de passe temporaire à changer (seule route permise avec la
 * session et la déconnexion). 204 : mot de passe changé, cookie de session renouvelé, autres sessions révoquées.
 * 400 `errors.nouveau` : 10 caractères minimum, une majuscule, un chiffre, différent du mot de passe actuel
 * (le temporaire). 401, 403 (origine). Changement journalisé, sans le mot de passe.
 * Règles : docs/api/regles-auth.md (§ 5).
 */
export async function POST(request: Request) {
  const garde = await protegerRoute(request, { permettreMotDePasseAChanger: true });
  if (garde instanceof Response) return garde;

  const corps = await lireCorpsJson(request.clone());
  if (corps instanceof Response) return corps;
  const nouveau = corps.nouveau;
  if (typeof nouveau !== "string" || nouveau.length > MOT_DE_PASSE_MAX) return refusNouveau(erreurMotDePasse(typeof nouveau === "string" ? nouveau : "")!);
  const erreur = erreurMotDePasse(nouveau);
  if (erreur) return refusNouveau(erreur);

  if (!modeDemoActif()) return relayerVersApi(request, "/auth/mot-de-passe");

  await delaiDemo();
  const resultat = changerMotDePasse(garde.id, nouveau);
  if (!resultat.ok) {
    if (resultat.raison === "identique") return refusNouveau(erreurMotDePasse(nouveau, { egalAuTemporaire: true })!);
    return probleme(401, "Session expirée", "Votre session a expiré. Reconnectez-vous pour continuer.");
  }
  await renouvelerSession(garde, resultat.generation);
  journaliserCompte(garde, maintenantServeur(), resultat.compte, "Mot de passe changé par l’utilisateur");
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

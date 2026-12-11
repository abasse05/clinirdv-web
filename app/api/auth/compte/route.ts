import { modeDemoActif } from "@/lib/server/comptes-demo";
import { lireCompteParId } from "@/lib/server/demo/comptes";
import { delaiDemo } from "@/lib/server/demo/delai";
import { probleme, protegerRoute, reponseJson } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import type { MonCompte } from "@/lib/types";

/**
 * GET /api/auth/compte → MonCompte { id, nomComplet, email, role } du compte connecté (écran Compte).
 * Tous les rôles ; le compte est toujours celui de la session, jamais un paramètre. Pas de mot de passe,
 * d'empreinte ni de jeton. 401 sans session valide. Règles : docs/api/regles-auth.md (§ 11).
 */
export async function GET(request: Request) {
  const garde = await protegerRoute(request);
  if (garde instanceof Response) return garde;

  if (!modeDemoActif()) return relayerVersApi(request, "/auth/compte");

  await delaiDemo();
  const compte = lireCompteParId(garde.id);
  if (!compte) return probleme(401, "Session expirée", "Votre session a expiré. Reconnectez-vous pour continuer.");
  const resultat: MonCompte = { id: compte.id, nomComplet: compte.nomComplet, email: compte.email, role: compte.role };
  return reponseJson(resultat);
}

import "server-only";
import { probleme } from "./http";

/*
 * Relais vers l'API .NET 10 — EMPLACEMENT RÉSERVÉ, non branché.
 *
 * Au branchement, les route handlers /api/... (après `protegerRoute`) appelleront :
 *   return relayerVersApi(request, "/patients");
 * Règles à respecter dans l'implémentation :
 * - URL de base : process.env.API_URL, lue ici uniquement (jamais NEXT_PUBLIC_).
 * - Chemin amont issu d'une liste blanche ou construit par le route handler, jamais recopié
 *   de l'URL entrante : la requête et son jeton ne doivent pas pouvoir viser un autre serveur.
 * - `redirect: "error"` : on ne suit pas une redirection de l'API avec le jeton.
 * - En-têtes envoyés : Accept, Content-Type, If-Match (version attendue d'une mutation, recopiée
 *   telle quelle après `lireIfMatch`), Authorization: Bearer <jeton d'accès lu dans la session
 *   (lib/server/session.ts)>. Jamais le Cookie ni l'Authorization du navigateur.
 * - 401 de l'API : tenter un rafraîchissement du jeton (cookie de rafraîchissement), sinon 401.
 * - Réponse : statut et corps JSON / ProblemDetails relayés tels quels (dont 409 `creneauxProposes`,
 *   `version-perimee`, `etat-incompatible`). En-têtes de l'API recopiés : liste fermée (Content-Type,
 *   ETag, Retry-After, Location) ; jamais Set-Cookie, Server, ni les en-têtes CORS ou de sécurité de
 *   l'API (ceux du navigateur viennent de next.config.ts). Voir docs/api/regles-securite-http.md.
 * - Aucune donnée patient ni jeton dans les logs.
 */

/** URL de base de l'API .NET (serveur uniquement). */
export function urlApi(): string | null {
  return process.env.API_URL?.trim() || null;
}

/** Relaie une requête vers l'API .NET. Non branché : répond 501 en ProblemDetails. */
export async function relayerVersApi(request: Request, chemin: string): Promise<Response> {
  void request;
  void chemin;
  return probleme(501, "Relais vers l’API non branché", "Cette fonction sera disponible au branchement de l’API.");
}

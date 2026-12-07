import "server-only";
import type { ProblemDetails, Role, SessionUtilisateur } from "@/lib/types";
import { lireSession } from "./session";

/*
 * Outils communs aux route handlers `/api/...`.
 * proxy.ts ne couvre pas /api/* : chaque route se protège elle-même avec `protegerRoute`.
 */

const METHODES_SURES = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Réponse d'erreur au format ProblemDetails (RFC 9457), jamais mise en cache.
 * `enTetes` : en-têtes supplémentaires, par exemple `Retry-After` sur un 429.
 */
export function probleme(status: number, title: string, detail?: string, enTetes?: Record<string, string>): Response {
  const corps: ProblemDetails = { type: "about:blank", title, status, ...(detail ? { detail } : {}) };
  return Response.json(corps, {
    status,
    headers: { ...enTetes, "Content-Type": "application/problem+json", "Cache-Control": "no-store" },
  });
}

/**
 * Protection CSRF : l'en-tête Origin doit être présent et désigner l'application elle-même.
 * Si APP_ORIGIN est définie, comparaison exacte avec elle ; sinon avec l'hôte de la requête
 * (X-Forwarded-Host derrière un reverse proxy, sinon Host), comme les Server Actions de Next.js.
 */
export function origineAutorisee(request: Request): boolean {
  const origine = request.headers.get("origin");
  if (!origine || origine === "null") return false;

  let url: URL;
  try {
    url = new URL(origine);
  } catch {
    return false;
  }

  const appOrigin = process.env.APP_ORIGIN?.trim();
  if (appOrigin) {
    try {
      return url.origin === new URL(appOrigin).origin;
    } catch {
      return false; // APP_ORIGIN mal formée : on refuse plutôt que d'ouvrir.
    }
  }

  const hote = (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))?.split(",")[0]?.trim();
  return !!hote && url.host === hote;
}

/**
 * Contrôle d'entrée d'un route handler : Origin (méthodes non sûres), session, rôle.
 * Renvoie la session, ou une Response ProblemDetails 401/403 à retourner telle quelle (jamais de redirection).
 *
 * ```ts
 * const garde = await protegerRoute(request, { roles: ["Admin"] });
 * if (garde instanceof Response) return garde;
 * ```
 */
export async function protegerRoute(
  request: Request,
  options: { roles?: readonly Role[]; verifierOrigine?: boolean } = {},
): Promise<SessionUtilisateur | Response> {
  const verifierOrigine = options.verifierOrigine ?? !METHODES_SURES.has(request.method.toUpperCase());
  if (verifierOrigine && !origineAutorisee(request)) {
    return probleme(403, "Requête refusée", "L’origine de la requête n’est pas autorisée.");
  }

  const session = await lireSession();
  if (!session) return probleme(401, "Session expirée", "Votre session a expiré. Reconnectez-vous pour continuer.");

  if (options.roles && !options.roles.includes(session.role)) {
    return probleme(403, "Accès refusé", "Vous n’avez pas accès à cet élément.");
  }
  return session;
}

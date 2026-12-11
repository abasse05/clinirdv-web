import "server-only";
import { ecartJours, estJourIso } from "@/lib/horloge";
import { MESSAGES_REFUS } from "@/lib/regles-rdv";
import { TYPES_PROBLEME, type ProblemDetails, type RaisonRefus, type Role, type SessionUtilisateur } from "@/lib/types";
import { lireEtatSession } from "./session";

/*
 * Outils communs aux route handlers `/api/...`.
 * proxy.ts ne couvre pas /api/* : chaque route se protège elle-même avec `protegerRoute`.
 */

const METHODES_SURES = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Réponse d'erreur au format ProblemDetails (RFC 9457), jamais mise en cache.
 * `enTetes` : en-têtes supplémentaires, par exemple `Retry-After` sur un 429.
 * `type` : identifiant du problème (`TYPES_PROBLEME` de lib/types.ts), "about:blank" par défaut.
 */
export function probleme(
  status: number,
  title: string,
  detail?: string,
  enTetes?: Record<string, string>,
  type: string = "about:blank",
  extensions?: Pick<ProblemDetails, "raison" | "errors" | "doublons" | "creneauxProposes" | "rendezVous">,
): Response {
  const corps: ProblemDetails = { type, title, status, ...(detail ? { detail } : {}), ...extensions };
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
 * Contrôle d'entrée d'un route handler : Origin (méthodes non sûres), session (revérifiée : révocation),
 * mot de passe temporaire à changer, rôle.
 * Renvoie la session, ou une Response ProblemDetails 401/403 à retourner telle quelle (jamais de redirection).
 * Tant que le mot de passe temporaire n'est pas changé : 403 `mot-de-passe-a-changer`, sauf pour les routes
 * qui passent `permettreMotDePasseAChanger` (changement de mot de passe, session courante).
 *
 * ```ts
 * const garde = await protegerRoute(request, { roles: ["Admin"] });
 * if (garde instanceof Response) return garde;
 * ```
 */
export async function protegerRoute(
  request: Request,
  options: { roles?: readonly Role[]; verifierOrigine?: boolean; permettreMotDePasseAChanger?: boolean } = {},
): Promise<SessionUtilisateur | Response> {
  const verifierOrigine = options.verifierOrigine ?? !METHODES_SURES.has(request.method.toUpperCase());
  if (verifierOrigine && !origineAutorisee(request)) {
    return probleme(403, "Requête refusée", "L’origine de la requête n’est pas autorisée.");
  }

  const { session, motDePasseAChanger } = await lireEtatSession();
  if (!session) return probleme(401, "Session expirée", "Votre session a expiré. Reconnectez-vous pour continuer.");
  if (motDePasseAChanger && !options.permettreMotDePasseAChanger) {
    return probleme(
      403,
      "Mot de passe à changer",
      "Choisissez votre mot de passe avant de continuer.",
      undefined,
      TYPES_PROBLEME.motDePasseAChanger,
    );
  }

  if (options.roles && !options.roles.includes(session.role)) {
    return probleme(403, "Accès refusé", "Vous n’avez pas accès à cet élément.");
  }
  return session;
}

/** Réponse JSON d'une route /api, jamais mise en cache (données propres à l'utilisateur). */
export function reponseJson(donnees: unknown, status = 200, enTetes?: Record<string, string>): Response {
  return Response.json(donnees, { status, headers: { ...enTetes, "Cache-Control": "no-store" } });
}

/** ETag fort d'une ressource versionnée : `"<version>"`. */
export function etag(version: string): string {
  return `"${version}"`;
}

/** ETag fort unique : caractères visibles hors guillemet et espace (RFC 9110, etagc). */
const RE_IF_MATCH = /^"([\x21\x23-\x7E]{1,200})"$/;

/**
 * Version attendue par une mutation, lue dans l'en-tête `If-Match` (convention de toutes les
 * modifications d'une ressource versionnée, voir docs/api/regles-rendez-vous.md).
 * Renvoie la version, ou une réponse 400 si l'en-tête manque, est faible (`W/"…"`), vaut `*`,
 * contient plusieurs valeurs ou est mal formé.
 */
export function lireIfMatch(request: Request): string | Response {
  const valeur = request.headers.get("if-match")?.trim() ?? "";
  const correspondance = RE_IF_MATCH.exec(valeur);
  if (!correspondance) {
    return probleme(
      400,
      "Requête invalide",
      "En-tête If-Match obligatoire : la version de l’élément, entre guillemets (ETag fort).",
    );
  }
  return correspondance[1];
}

/** Jour ISO « AAAA-MM-JJ » valide, ou `null`. */
export function lireJourIso(valeur: string | null): string | null {
  return valeur && estJourIso(valeur) ? valeur : null;
}

/**
 * Plage de jours `?du=AAAA-MM-JJ&au=AAAA-MM-JJ` (bornes incluses) : `du ≤ au` et au plus `maxJours` jours.
 * Renvoie la plage, ou une réponse 400 en ProblemDetails.
 */
export function lirePlage(params: URLSearchParams, maxJours: number): { du: string; au: string } | Response {
  const du = lireJourIso(params.get("du"));
  const au = lireJourIso(params.get("au"));
  if (!du || !au) {
    return probleme(400, "Requête invalide", "Les paramètres « du » et « au » sont obligatoires, au format AAAA-MM-JJ.");
  }
  const jours = ecartJours(du, au) + 1;
  if (jours < 1) return probleme(400, "Requête invalide", "La date « du » doit précéder ou égaler la date « au ».");
  if (jours > maxJours) return probleme(400, "Requête invalide", `La période demandée dépasse ${maxJours} jours.`);
  return { du, au };
}

/**
 * 409 `version-perimee` : la version de `If-Match` ne correspond plus (modifié sur un autre poste).
 * `detail` : phrase propre à la ressource (rendez-vous par défaut).
 */
export function versionPerimee(detail = "Ce rendez-vous vient d’être modifié sur un autre poste."): Response {
  return probleme(409, "Version périmée", detail, undefined, TYPES_PROBLEME.versionPerimee);
}

/** 409 `etat-incompatible` avec sa `raison` stable et la phrase prête à afficher (lib/regles-rdv.ts). */
export function refus(raison: RaisonRefus): Response {
  return probleme(409, "Action impossible", MESSAGES_REFUS[raison], undefined, TYPES_PROBLEME.etatIncompatible, { raison });
}

/** Corps JSON d'une requête : un objet, ou une réponse 400 (corps absent, invalide ou non objet). */
export async function lireCorpsJson(request: Request): Promise<Record<string, unknown> | Response> {
  const invalide = () => probleme(400, "Requête invalide", "Le corps de la requête doit être un objet JSON.");
  try {
    const corps: unknown = await request.json();
    return corps && typeof corps === "object" && !Array.isArray(corps) ? (corps as Record<string, unknown>) : invalide();
  } catch {
    return invalide();
  }
}

import { ROUTE_CONNEXION, cheminRetourSur, isActive } from "./navigation";
import type { ProblemDetails } from "./types";

/*
 * Client HTTP du navigateur, modèle BFF.
 * - N'appelle que les routes Next.js /api/... (chemins relatifs, même origine).
 * - Aucun jeton côté navigateur : le cookie de session httpOnly est envoyé automatiquement,
 *   et ce sont les route handlers qui parlent à l'API .NET (lib/server/).
 * - Erreurs : lève ApiError avec le ProblemDetails reçu.
 * Seuls les services (lib/services/*) l'utilisent ; les écrans appellent les services.
 */

export class ApiError extends Error {
  constructor(public readonly problem: ProblemDetails) {
    super(problem.detail ?? problem.title);
    this.name = "ApiError";
  }
  get status() {
    return this.problem.status;
  }
  /** 401 : session expirée → retour à la connexion. */
  get sessionExpiree() {
    return this.status === 401;
  }
  /** 403 : rôle insuffisant (ex. médecin sur le patient d'un confrère). */
  get accesRefuse() {
    return this.status === 403;
  }
  /** 409 : créneau pris entre-temps, ou version périmée. */
  get conflit() {
    return this.status === 409;
  }
}

type Options = Omit<RequestInit, "body" | "credentials"> & {
  body?: unknown;
  /**
   * Sur un 401, renvoyer vers /connexion?retour=<page courante> (défaut : oui).
   * À désactiver pour la connexion elle-même, où 401 signifie « identifiants refusés ».
   */
  rediriger401?: boolean;
};

export async function api<T>(chemin: string, { body, headers, rediriger401 = true, ...init }: Options = {}): Promise<T> {
  if (typeof window === "undefined") {
    throw new Error("api() s’utilise dans le navigateur. Côté serveur, passer par lib/server/.");
  }
  if (!chemin.startsWith("/api/")) {
    throw new Error("api() n’appelle que les routes /api/... de Next.js (chemin relatif).");
  }

  let response: Response;
  try {
    response = await fetch(chemin, {
      cache: "no-store",
      ...init,
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError({ title: "Hors connexion", status: 0, detail: "Impossible de joindre le serveur de la clinique." });
  }

  if (response.status === 204) return undefined as T;
  const isJson = response.headers.get("content-type")?.includes("json");
  const payload = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    const problem: ProblemDetails =
      payload && typeof payload === "object" && "title" in payload
        ? (payload as ProblemDetails)
        : { title: response.statusText || "Erreur", status: response.status };
    if (response.status === 401 && rediriger401) retourConnexion();
    throw new ApiError(problem);
  }
  return payload as T;
}

/** Session expirée : rechargement complet vers la connexion, avec la page courante en retour. */
function retourConnexion() {
  const { pathname, search } = window.location;
  if (isActive(pathname, ROUTE_CONNEXION)) return;
  const retour = cheminRetourSur(`${pathname}${search}`);
  window.location.assign(
    retour && retour !== "/" ? `${ROUTE_CONNEXION}?retour=${encodeURIComponent(retour)}` : ROUTE_CONNEXION,
  );
}

/** Message français prêt à afficher pour une erreur d'API. */
export function messageErreur(error: unknown): string {
  if (!(error instanceof ApiError)) return "Une erreur inattendue est survenue.";
  if (error.status === 0) return "Hors connexion. Vos données sont conservées ; réessayez au retour du réseau.";
  if (error.sessionExpiree) return "Votre session a expiré. Reconnectez-vous pour continuer.";
  if (error.accesRefuse) return "Vous n’avez pas accès à cet élément.";
  if (error.conflit) return error.problem.detail ?? "Cet élément vient d’être modifié par un autre poste.";
  if (error.status >= 500) return "Le serveur de la clinique ne répond pas. Réessayez dans un instant.";
  return error.problem.detail ?? error.problem.title;
}

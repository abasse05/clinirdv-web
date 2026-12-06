import type { ProblemDetails } from "./types";

/**
 * Client minimal de l'API .NET.
 * - Base : NEXT_PUBLIC_API_URL (ex. https://api.lespalmiers.ci)
 * - Jeton JWT fourni par getToken() (à brancher sur votre stockage de session)
 * - Erreurs : lève ApiError avec le ProblemDetails renvoyé par l'API
 */

export class ApiError extends Error {
  constructor(public readonly problem: ProblemDetails) {
    super(problem.detail ?? problem.title);
    this.name = "ApiError";
  }
  get status() {
    return this.problem.status;
  }
  /** 401 : session expirée → rediriger vers la connexion. */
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

type Options = Omit<RequestInit, "body"> & { body?: unknown };

let tokenProvider: () => string | null = () => null;

/** À appeler une fois au démarrage pour fournir le jeton JWT courant. */
export function configureApi(getToken: () => string | null) {
  tokenProvider = getToken;
}

export async function api<T>(path: string, { body, headers, ...init }: Options = {}): Promise<T> {
  const base = process.env.NEXT_PUBLIC_API_URL ?? "";
  const token = tokenProvider();
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError({ title: "Hors connexion", status: 0, detail: "Impossible de joindre le serveur de la clinique." });
  }

  if (response.status === 204) return undefined as T;
  const isJson = response.headers.get("content-type")?.includes("json");
  const payload = isJson ? await response.json() : null;

  if (!response.ok) {
    const problem: ProblemDetails =
      payload && typeof payload === "object" && "title" in payload
        ? (payload as ProblemDetails)
        : { title: response.statusText || "Erreur", status: response.status };
    throw new ApiError(problem);
  }
  return payload as T;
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

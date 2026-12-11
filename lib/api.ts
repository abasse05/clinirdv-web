import { ROUTE_CONNEXION, ROUTE_NOUVEAU_MOT_DE_PASSE, cheminConnexion, isActive } from "./navigation";
import { TYPES_PROBLEME, type ProblemDetails } from "./types";

/*
 * Client HTTP du navigateur, modèle BFF.
 * - N'appelle que les routes Next.js /api/... (chemins relatifs, même origine).
 * - Aucun jeton côté navigateur : le cookie de session httpOnly est envoyé automatiquement,
 *   et ce sont les route handlers qui parlent à l'API .NET (lib/server/).
 * - Erreurs : lève ApiError avec le ProblemDetails reçu.
 * Seuls les services (lib/services/*) l'utilisent ; les écrans appellent les services.
 */

export class ApiError extends Error {
  /** Délai d'attente demandé par le serveur, en secondes (en-tête `Retry-After`, surtout sur 429). */
  readonly retryAfter?: number;

  constructor(
    public readonly problem: ProblemDetails,
    options: { retryAfter?: number } = {},
  ) {
    super(problem.detail ?? problem.title);
    this.name = "ApiError";
    this.retryAfter = options.retryAfter;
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
  /** 409 : créneau pris entre-temps, patient déjà attendu, version périmée, action impossible, doublon possible. */
  get conflit() {
    return this.status === 409;
  }
  /** 409 dû à une version périmée (`If-Match`) : l'élément a été modifié sur un autre poste. */
  get versionPerimee() {
    return this.status === 409 && this.problem.type === TYPES_PROBLEME.versionPerimee;
  }
  /** 409 `doublon-possible` : des patients existants ressemblent au dossier (liste dans `problem.doublons`). */
  get doublonPossible() {
    return this.status === 409 && this.problem.type === TYPES_PROBLEME.doublonPossible;
  }
  /** 409 `creneau-pris` : le créneau vient d'être pris ; propositions dans `problem.creneauxProposes`. */
  get creneauPris() {
    return this.status === 409 && this.problem.type === TYPES_PROBLEME.creneauPris;
  }
  /** 409 `patient-indisponible` : le patient a déjà un RDV qui chevauche ce créneau. */
  get patientIndisponible() {
    return this.status === 409 && this.problem.type === TYPES_PROBLEME.patientIndisponible;
  }
  /** 422 `creneau-invalide` : créneau passé, dimanche, hors horaires, trop loin, médecin inactif (`problem.raison`). */
  get creneauInvalide() {
    return this.status === 422 && this.problem.type === TYPES_PROBLEME.creneauInvalide;
  }
  /** 409 `rdv-a-reprogrammer` : des RDV sortiraient des horaires (liste dans `problem.rendezVous`), à confirmer. */
  get rdvAReprogrammer() {
    return this.status === 409 && this.problem.type === TYPES_PROBLEME.rdvAReprogrammer;
  }
  /** 409 `compte-protege` : soi-même ou dernier Admin actif (`problem.raison`). */
  get compteProtege() {
    return this.status === 409 && this.problem.type === TYPES_PROBLEME.compteProtege;
  }
  /** 409 `email-pris` : adresse déjà utilisée par un autre compte. */
  get emailPris() {
    return this.status === 409 && this.problem.type === TYPES_PROBLEME.emailPris;
  }
  /** 403 `mot-de-passe-a-changer` : mot de passe temporaire à changer avant toute autre action. */
  get motDePasseAChanger() {
    return this.status === 403 && this.problem.type === TYPES_PROBLEME.motDePasseAChanger;
  }
  /** 429 : trop de tentatives (blocage temporaire), voir `retryAfter`. */
  get tropDeTentatives() {
    return this.status === 429;
  }
}

/** Lit `Retry-After` (secondes ou date HTTP) et renvoie un nombre de secondes, ou `undefined`. */
function lireRetryAfter(valeur: string | null): number | undefined {
  if (!valeur) return undefined;
  const texte = valeur.trim();
  if (/^\d+$/.test(texte)) return Number(texte);
  const date = Date.parse(texte);
  if (Number.isNaN(date)) return undefined;
  return Math.max(0, Math.ceil((date - Date.now()) / 1000));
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
    if (response.status === 403 && problem.type === TYPES_PROBLEME.motDePasseAChanger) versChoixMotDePasse();
    throw new ApiError(problem, { retryAfter: lireRetryAfter(response.headers.get("retry-after")) });
  }
  return payload as T;
}

/**
 * En-tête de toute modification d'une ressource versionnée : `If-Match: "<version>"` (ETag fort).
 * `api(chemin, { method: "POST", headers: enTeteVersion(rdv.version) })`.
 */
export function enTeteVersion(version: string): { "If-Match": string } {
  return { "If-Match": `"${version}"` };
}

/**
 * Session expirée : rechargement complet vers la connexion, avec la page courante en retour
 * et `expiree=1` (un 401 en cours d'utilisation signifie que la session a expiré).
 */
function retourConnexion() {
  const { pathname, search } = window.location;
  if (isActive(pathname, ROUTE_CONNEXION)) return;
  window.location.assign(cheminConnexion(`${pathname}${search}`, true));
}

/** Mot de passe temporaire à changer (réinitialisé pendant l'utilisation) : rechargement vers l'écran de choix. */
function versChoixMotDePasse() {
  if (isActive(window.location.pathname, ROUTE_NOUVEAU_MOT_DE_PASSE)) return;
  window.location.assign(ROUTE_NOUVEAU_MOT_DE_PASSE);
}

/** Message français prêt à afficher pour une erreur d'API. */
export function messageErreur(error: unknown): string {
  if (!(error instanceof ApiError)) return "Une erreur inattendue est survenue.";
  if (error.status === 0) return "Hors connexion. Vos données sont conservées ; réessayez au retour du réseau.";
  if (error.sessionExpiree) return "Votre session a expiré. Reconnectez-vous pour continuer.";
  if (error.accesRefuse) return "Vous n’avez pas accès à cet élément.";
  if (error.conflit) return error.problem.detail ?? "Cet élément vient d’être modifié par un autre poste.";
  if (error.tropDeTentatives) {
    if (error.retryAfter === undefined) return "Trop de tentatives. Réessayez plus tard.";
    const minutes = Math.max(1, Math.ceil(error.retryAfter / 60));
    return `Trop de tentatives. Réessayez dans ${minutes} minute${minutes > 1 ? "s" : ""}.`;
  }
  if (error.status >= 500) return "Le serveur de la clinique ne répond pas. Réessayez dans un instant.";
  return error.problem.detail ?? error.problem.title;
}

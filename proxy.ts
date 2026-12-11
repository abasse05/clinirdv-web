import { NextResponse, type NextRequest } from "next/server";
import {
  ROUTE_ACCES_REFUSE,
  ROUTE_ACCUEIL,
  ROUTE_CONNEXION,
  ROUTE_NOUVEAU_MOT_DE_PASSE,
  cheminConnexion,
  isActive,
  roleAutorise,
} from "@/lib/navigation";
import { CACHE_PRIVE, construireCsp, genererNonce, requeteLocale } from "@/lib/server/securite";
import { lireEtatCookie } from "@/lib/server/session";

/** Vitrines du kit : CSP appliquée, mais aucune vérification de session. */
const ROUTE_KIT = "/kit";

/*
 * Deux rôles :
 * 1. CSP à nonce sur chaque page (lib/server/securite.ts) : le nonce part dans l'en-tête de la requête
 *    (Next l'y lit et l'appose sur ses scripts et styles ; app/layout.tsx le lit via `x-nonce`)
 *    et dans l'en-tête de la réponse (le navigateur l'applique).
 * 2. Vérifications « optimistes » avant le rendu : lecture du cookie de session uniquement (`lireEtatCookie`,
 *    sans le magasin des comptes : une session révoquée passe ici, et le layout la refuse).
 *    Ce n'est pas la seule barrière : les layouts revérifient (lireSession, exigerRole),
 *    les route handlers /api/* se protègent eux-mêmes (protegerRoute), et l'API .NET répond 403.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const dev = process.env.NODE_ENV === "development";
  const nonce = genererNonce();
  const csp = construireCsp(nonce, { dev, upgrade: !dev && !requeteLocale(request.headers) });

  // Kit : CSP seulement.
  if (isActive(pathname, ROUTE_KIT)) return suivant(request, nonce, csp);

  const { session, perimee, motDePasseAChanger } = await lireEtatCookie();

  // Page de connexion : déjà connecté → accueil (ou choix du mot de passe).
  // Avec `expiree=1`, la page s'affiche même si un cookie est présent : c'est le retour d'un layout qui a refusé
  // une session révoquée (le cookie seul ne le dit pas) ; sans cette exception, les deux se renverraient la page.
  if (isActive(pathname, ROUTE_CONNEXION)) {
    if (!session || request.nextUrl.searchParams.get("expiree") === "1") return suivant(request, nonce, csp);
    return rediriger(request, motDePasseAChanger ? ROUTE_NOUVEAU_MOT_DE_PASSE : ROUTE_ACCUEIL);
  }

  // Toute autre route couverte appartient à (app) : session obligatoire.
  // Cookie présent mais périmé ou invalide → expiree=1 ; cookie absent → pas d'info.
  if (!session) {
    return rediriger(request, cheminConnexion(`${pathname}${search}`, perimee));
  }

  // Mot de passe temporaire : seule la page de choix du mot de passe est ouverte ; elle se ferme ensuite.
  const pageMotDePasse = isActive(pathname, ROUTE_NOUVEAU_MOT_DE_PASSE);
  if (motDePasseAChanger && !pageMotDePasse) return rediriger(request, ROUTE_NOUVEAU_MOT_DE_PASSE);
  if (!motDePasseAChanger && pageMotDePasse) return rediriger(request, ROUTE_ACCUEIL);

  // Rôle non autorisé pour cette route (route inconnue : laissée à Next.js, 404).
  if (roleAutorise(pathname, session.role) === false) {
    return rediriger(request, ROUTE_ACCES_REFUSE);
  }

  // Écran connecté : données patients, rien en cache après la déconnexion.
  return suivant(request, nonce, csp, { prive: true });
}

/** Poursuit le rendu avec le nonce et la CSP (requête et réponse). */
function suivant(request: NextRequest, nonce: string, csp: string, options: { prive?: boolean } = {}) {
  const enTetes = new Headers(request.headers);
  enTetes.set("x-nonce", nonce);
  enTetes.set("Content-Security-Policy", csp);

  const reponse = NextResponse.next({ request: { headers: enTetes } });
  reponse.headers.set("Content-Security-Policy", csp);
  if (options.prive) reponse.headers.set("Cache-Control", CACHE_PRIVE);
  return reponse;
}

/** Redirection vers un chemin interne, toujours sur la même origine. */
function rediriger(request: NextRequest, chemin: string) {
  return NextResponse.redirect(new URL(chemin, request.nextUrl.origin));
}

export const config = {
  matcher: [
    /*
     * Toutes les routes sauf :
     * - /api/* (les route handlers vérifient eux-mêmes et répondent 401/403 en JSON ;
     *   leurs en-têtes de sécurité viennent de next.config.ts) ;
     * - _next/static, _next/image et les fichiers statiques de public/ (liste fermée d'extensions :
     *   un chemin applicatif contenant un point, ex. /patients/jean.dupont, reste couvert).
     * /kit et /kit/metier sont couverts pour la CSP, sans vérification de session.
     */
    "/((?!api/|_next/static|_next/image|.*\\.(?:ico|png|jpe?g|gif|svg|webp|avif|txt|xml|webmanifest|woff2?)$).*)",
  ],
};

import { NextResponse, type NextRequest } from "next/server";
import {
  ROUTE_ACCES_REFUSE,
  ROUTE_ACCUEIL,
  ROUTE_CONNEXION,
  cheminConnexion,
  isActive,
  roleAutorise,
} from "@/lib/navigation";
import { lireEtatSession } from "@/lib/server/session";

/*
 * Vérifications « optimistes » avant le rendu : lecture du cookie de session uniquement.
 * Ce n'est pas la seule barrière : les layouts revérifient (lireSession, exigerRole),
 * les route handlers /api/* se protègent eux-mêmes (protegerRoute), et l'API .NET répond 403.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const { session, perimee } = await lireEtatSession();

  // Page de connexion : déjà connecté → accueil.
  if (isActive(pathname, ROUTE_CONNEXION)) {
    return session ? rediriger(request, ROUTE_ACCUEIL) : NextResponse.next();
  }

  // Toute autre route couverte appartient à (app) : session obligatoire.
  // Cookie présent mais périmé ou invalide → expiree=1 ; cookie absent → pas d'info.
  if (!session) {
    return rediriger(request, cheminConnexion(`${pathname}${search}`, perimee));
  }

  // Rôle non autorisé pour cette route (route inconnue : laissée à Next.js, 404).
  if (roleAutorise(pathname, session.role) === false) {
    return rediriger(request, ROUTE_ACCES_REFUSE);
  }

  return NextResponse.next();
}

/** Redirection vers un chemin interne, toujours sur la même origine. */
function rediriger(request: NextRequest, chemin: string) {
  return NextResponse.redirect(new URL(chemin, request.nextUrl.origin));
}

export const config = {
  matcher: [
    /*
     * Toutes les routes sauf :
     * - /api/* (les route handlers vérifient eux-mêmes et répondent 401/403 en JSON) ;
     * - /kit et /kit/metier (vitrines du kit) ;
     * - _next/static, _next/image et les fichiers statiques de public/ (liste fermée d'extensions :
     *   un chemin applicatif contenant un point, ex. /patients/jean.dupont, reste couvert).
     */
    "/((?!api/|kit$|kit/|_next/static|_next/image|.*\\.(?:ico|png|jpe?g|gif|svg|webp|avif|txt|xml|webmanifest|woff2?)$).*)",
  ],
};

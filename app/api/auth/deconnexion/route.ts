import { origineAutorisee, probleme } from "@/lib/server/http";
import { fermerSession } from "@/lib/server/session";

/**
 * POST /api/auth/deconnexion — supprime la session. 204 ; 403 si l'origine est refusée.
 * Pas de `protegerRoute` : la déconnexion doit réussir même si la session a déjà expiré.
 */
export async function POST(request: Request) {
  if (!origineAutorisee(request)) {
    return probleme(403, "Requête refusée", "L’origine de la requête n’est pas autorisée.");
  }
  await fermerSession();
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

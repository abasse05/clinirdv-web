import { protegerRoute } from "@/lib/server/http";

/**
 * GET /api/auth/session — utilisateur courant (id, nom complet, rôle) ou 401.
 * Permise avec un mot de passe temporaire à changer (l'écran de choix du mot de passe en a besoin).
 */
export async function GET(request: Request) {
  const garde = await protegerRoute(request, { permettreMotDePasseAChanger: true });
  if (garde instanceof Response) return garde;
  return Response.json(garde, { headers: { "Cache-Control": "no-store" } });
}

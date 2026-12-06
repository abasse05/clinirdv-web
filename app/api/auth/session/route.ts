import { protegerRoute } from "@/lib/server/http";

/** GET /api/auth/session — utilisateur courant (id, nom complet, rôle) ou 401. */
export async function GET(request: Request) {
  const garde = await protegerRoute(request);
  if (garde instanceof Response) return garde;
  return Response.json(garde, { headers: { "Cache-Control": "no-store" } });
}

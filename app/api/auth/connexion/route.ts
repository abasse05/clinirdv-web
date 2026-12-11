import { blocageDemo, echecDemo, modeDemoActif, succesDemo } from "@/lib/server/comptes-demo";
import { origineAutorisee, probleme } from "@/lib/server/http";
import { ouvrirSession } from "@/lib/server/session";
import type { SessionUtilisateur } from "@/lib/types";

const LONGUEUR_MAX_EMAIL = 320;
const LONGUEUR_MAX_MOT_DE_PASSE = 256;

/**
 * POST /api/auth/connexion — { email, motDePasse }
 * 200 : utilisateur connecté et `doitChangerMotDePasse` (cookie de session posé) · 400 : corps invalide
 * 401 : identifiants refusés (message volontairement générique) · 403 : origine refusée
 * 429 : trop de tentatives, avec `Retry-After` en secondes (simulé en mode démo)
 */
export async function POST(request: Request) {
  if (!origineAutorisee(request)) {
    return probleme(403, "Requête refusée", "L’origine de la requête n’est pas autorisée.");
  }

  let corps: unknown;
  try {
    corps = await request.json();
  } catch {
    return probleme(400, "Requête invalide", "Le corps de la requête doit être un JSON valide.");
  }

  const { email, motDePasse } = (typeof corps === "object" && corps !== null ? corps : {}) as Record<string, unknown>;
  if (
    typeof email !== "string" ||
    typeof motDePasse !== "string" ||
    !email.trim() ||
    !motDePasse ||
    email.length > LONGUEUR_MAX_EMAIL ||
    motDePasse.length > LONGUEUR_MAX_MOT_DE_PASSE
  ) {
    return probleme(400, "Requête invalide", "Adresse e-mail et mot de passe sont obligatoires.");
  }

  // Mode démo : simulation du blocage prévu côté API .NET (5 échecs en 15 min → 15 min).
  const demo = modeDemoActif();
  const attente = demo ? blocageDemo(email) : null;
  if (attente !== null) {
    return probleme(429, "Trop de tentatives", "Trop de tentatives de connexion. Réessayez plus tard.", {
      "Retry-After": String(attente),
    });
  }

  const session = await ouvrirSession(email, motDePasse);
  if (!session) {
    if (demo) echecDemo(email);
    return probleme(401, "Connexion impossible", "Adresse e-mail ou mot de passe incorrect.");
  }
  if (demo) succesDemo(email);
  return Response.json(session satisfies SessionUtilisateur & { doitChangerMotDePasse: boolean }, { headers: { "Cache-Control": "no-store" } });
}

import { modeDemoActif } from "@/lib/server/comptes-demo";
import { delaiDemo } from "@/lib/server/demo/delai";
import { accesRefuse, medecinDeSession } from "@/lib/server/demo/droits";
import { lireMedecins } from "@/lib/server/demo/magasin";
import { protegerRoute, reponseJson } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";

/**
 * GET /api/medecins → Medecin[] (actifs et inactifs, avec horaires), triés par nom.
 * Secrétaire et Admin : tous. Médecin : sa propre fiche uniquement (horaires, créneaux, pause).
 * Règles côté API .NET : docs/api/regles-medecins.md.
 */
export async function GET(request: Request) {
  const garde = await protegerRoute(request);
  if (garde instanceof Response) return garde;

  if (!modeDemoActif()) return relayerVersApi(request, "/medecins");

  await delaiDemo();
  if (garde.role === "Medecin") {
    const moi = medecinDeSession(garde);
    return moi ? reponseJson([moi]) : accesRefuse();
  }
  return reponseJson(lireMedecins().sort((a, b) => a.nom.localeCompare(b.nom, "fr") || a.prenoms.localeCompare(b.prenoms, "fr")));
}

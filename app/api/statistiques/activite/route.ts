import { modeDemoActif } from "@/lib/server/comptes-demo";
import { delaiDemo } from "@/lib/server/demo/delai";
import { calculerActivite } from "@/lib/server/demo/statistiques";
import { lirePlage, protegerRoute, reponseJson } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";

const PLAGE_MAX_JOURS = 31;

/**
 * GET /api/statistiques/activite?du=AAAA-MM-JJ&au=AAAA-MM-JJ → StatistiquesActivite. Admin uniquement.
 * 400 : dates invalides, du > au, plus de 31 jours. 401 sans session, 403 pour les autres rôles.
 * Règles côté API .NET : docs/api/regles-statistiques.md.
 */
export async function GET(request: Request) {
  const garde = await protegerRoute(request, { roles: ["Admin"] });
  if (garde instanceof Response) return garde;

  const plage = lirePlage(new URL(request.url).searchParams, PLAGE_MAX_JOURS);
  if (plage instanceof Response) return plage;

  if (!modeDemoActif()) {
    return relayerVersApi(request, `/statistiques/activite?${new URLSearchParams(plage)}`);
  }

  await delaiDemo();
  return reponseJson(calculerActivite(plage.du, plage.au));
}

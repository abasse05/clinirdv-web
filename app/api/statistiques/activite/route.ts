import { lirePeriode, plagePeriode } from "@/lib/periodes";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { delaiDemo } from "@/lib/server/demo/delai";
import { calculerActivite } from "@/lib/server/demo/statistiques";
import { lireJourIso, lirePlage, probleme, protegerRoute, reponseJson } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";

const PLAGE_MAX_JOURS = 31;

const invalide = (detail: string) => probleme(400, "Requête invalide", detail);

/**
 * Paramètres de la demande, sous l'une des deux formes (jamais mêlées) :
 * - `?periode=jour|semaine|mois&date=AAAA-MM-JJ` : la période qui contient la date (vue d'ensemble Admin) ;
 * - `?du=AAAA-MM-JJ&au=AAAA-MM-JJ` : plage libre de 31 jours au plus.
 * Renvoie la requête à relayer et la plage calculée, ou une réponse 400.
 */
function lireDemande(params: URLSearchParams): { requete: URLSearchParams; plage: { du: string; au: string } } | Response {
  if (!params.has("periode") && !params.has("date")) {
    const plage = lirePlage(params, PLAGE_MAX_JOURS);
    return plage instanceof Response ? plage : { requete: new URLSearchParams(plage), plage };
  }
  if (params.has("du") || params.has("au")) {
    return invalide("Utilisez soit « periode » et « date », soit « du » et « au », pas les deux.");
  }
  const periode = lirePeriode(params.get("periode"));
  if (!periode) return invalide("Le paramètre « periode » doit valoir jour, semaine ou mois.");
  const date = lireJourIso(params.get("date"));
  if (!date) return invalide("Le paramètre « date » est obligatoire avec « periode », au format AAAA-MM-JJ.");
  return { requete: new URLSearchParams({ periode, date }), plage: plagePeriode(periode, date) };
}

/**
 * GET /api/statistiques/activite?periode=semaine&date=2026-12-07 (ou ?du=…&au=…) → StatistiquesActivite.
 * Admin uniquement : 401 sans session, 403 pour les autres rôles.
 * 400 : période inconnue, date absente ou invalide, formes mêlées, du > au, plus de 31 jours.
 * Règles et définitions des indicateurs côté API .NET : docs/api/regles-statistiques.md.
 */
export async function GET(request: Request) {
  const garde = await protegerRoute(request, { roles: ["Admin"] });
  if (garde instanceof Response) return garde;

  const demande = lireDemande(new URL(request.url).searchParams);
  if (demande instanceof Response) return demande;

  if (!modeDemoActif()) {
    return relayerVersApi(request, `/statistiques/activite?${demande.requete}`);
  }

  await delaiDemo();
  return reponseJson(calculerActivite(demande.plage.du, demande.plage.au));
}

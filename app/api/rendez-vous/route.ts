import { modeDemoActif } from "@/lib/server/comptes-demo";
import { delaiDemo } from "@/lib/server/demo/delai";
import { perimetreRendezVous } from "@/lib/server/demo/droits";
import { lireRendezVous } from "@/lib/server/demo/magasin";
import { lirePlage, probleme, protegerRoute, reponseJson } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";

const PLAGE_MAX_JOURS = 31;
const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * GET /api/rendez-vous?du=AAAA-MM-JJ&au=AAAA-MM-JJ[&medecinId=…] → RendezVous[] triés par début.
 * Tous les rôles. Médecin : uniquement ses propres RDV ; `medecinId` d'un confrère → 403.
 * 400 : dates absentes ou invalides, du > au, plus de 31 jours, medecinId mal formé. 401 sans session.
 * Règles côté API .NET : docs/api/regles-rendez-vous.md.
 */
export async function GET(request: Request) {
  const garde = await protegerRoute(request);
  if (garde instanceof Response) return garde;

  const params = new URL(request.url).searchParams;
  const plage = lirePlage(params, PLAGE_MAX_JOURS);
  if (plage instanceof Response) return plage;
  const medecinId = params.get("medecinId");
  if (medecinId !== null && !RE_ID.test(medecinId)) {
    return probleme(400, "Requête invalide", "Identifiant de médecin invalide.");
  }

  if (!modeDemoActif()) {
    const amont = new URLSearchParams({ du: plage.du, au: plage.au, ...(medecinId ? { medecinId } : {}) });
    return relayerVersApi(request, `/rendez-vous?${amont}`);
  }

  await delaiDemo();
  const perimetre = perimetreRendezVous(garde, medecinId);
  if (perimetre instanceof Response) return perimetre;
  return reponseJson(lireRendezVous({ ...plage, medecinId: perimetre.medecinId }));
}

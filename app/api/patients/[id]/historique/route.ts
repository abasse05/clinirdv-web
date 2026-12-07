import { modeDemoActif } from "@/lib/server/comptes-demo";
import { delaiDemo } from "@/lib/server/demo/delai";
import { perimetrePatient } from "@/lib/server/demo/droits";
import { lirePatientParId, lireRendezVousDuPatient } from "@/lib/server/demo/magasin";
import { maintenantServeur } from "@/lib/server/horloge";
import { probleme, protegerRoute, reponseJson } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import { RE_ID, type ContexteId } from "@/lib/server/rendez-vous";
import type { HistoriquePatient } from "@/lib/types";

const TAILLE_DEFAUT = 20;
const TAILLE_MAX = 50;

/**
 * GET /api/patients/{id}/historique[?taille=20] → HistoriquePatient : dernière visite et RDV du patient.
 * Tous les rôles. Médecin : seulement un patient qui a au moins un RDV avec lui (sinon 403), et seulement ces RDV-là.
 * 400 : id ou taille invalide (1 à 50). 401. 404 : patient inconnu. Lecture non journalisée.
 * Règles côté API .NET : docs/api/regles-patients.md.
 */
export async function GET(request: Request, ctx: ContexteId) {
  const garde = await protegerRoute(request);
  if (garde instanceof Response) return garde;

  const { id } = await ctx.params;
  if (!RE_ID.test(id)) return probleme(400, "Requête invalide", "Identifiant de patient invalide.");
  const brut = new URL(request.url).searchParams.get("taille");
  const taille = brut === null ? TAILLE_DEFAUT : /^\d{1,2}$/.test(brut) ? Number(brut) : NaN;
  if (!(taille >= 1 && taille <= TAILLE_MAX)) {
    return probleme(400, "Requête invalide", `« taille » doit être un entier de 1 à ${TAILLE_MAX}.`);
  }

  if (!modeDemoActif()) return relayerVersApi(request, `/patients/${id}/historique?taille=${taille}`);

  await delaiDemo();
  const patient = lirePatientParId(id);
  if (!patient) return probleme(404, "Patient introuvable", "Ce patient n’existe pas.");
  const perimetre = perimetrePatient(garde, id);
  if (perimetre instanceof Response) return perimetre;

  const rdvs = lireRendezVousDuPatient(id, perimetre.medecinId);
  const maintenant = maintenantServeur().getTime();
  const visite = rdvs.find((r) => r.statut === "Honore" && Date.parse(r.debut) < maintenant);
  const historique: HistoriquePatient = {
    patient: {
      id: patient.id,
      nom: patient.nom,
      prenoms: patient.prenoms,
      telephone: patient.telephone,
      sexe: patient.sexe,
      dateNaissance: patient.dateNaissance,
    },
    derniereVisite: visite ? { rendezVousId: visite.id, debut: visite.debut, medecin: visite.medecin } : null,
    rendezVous: rdvs.slice(0, taille),
  };
  return reponseJson(historique);
}

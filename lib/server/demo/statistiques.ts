import "server-only";
import { ajouterJours, ecartJours, jourDeSemaine, jourIso } from "@/lib/horloge";
import { STATUTS_RDV, type MedecinResume, type StatistiquesActivite, type StatutRdv } from "@/lib/types";
import { lireMedecins, lirePatients, lireRendezVous } from "./magasin";

/**
 * Période de comparaison :
 * - mois civil complet (du 1er au dernier jour) → mois civil précédent ;
 * - sinon, même période décalée d'un nombre entier de semaines (jour → même jour la semaine
 *   précédente, semaine lundi–samedi → semaine précédente), pour comparer les mêmes jours ouvrés.
 */
export function periodePrecedente(du: string, au: string): { du: string; au: string } {
  const premierDuMois = du.endsWith("-01");
  const dernierDuMois = ajouterJours(au, 1).endsWith("-01");
  if (premierDuMois && dernierDuMois && du.slice(0, 7) === au.slice(0, 7)) {
    const finPrecedent = ajouterJours(du, -1);
    return { du: `${finPrecedent.slice(0, 7)}-01`, au: finPrecedent };
  }
  const decalage = Math.ceil((ecartJours(du, au) + 1) / 7) * 7;
  return { du: ajouterJours(du, -decalage), au: ajouterJours(au, -decalage) };
}

/** Calcul de GET /api/statistiques/activite à partir du magasin de démo (le calcul reviendra à l'API .NET). */
export function calculerActivite(du: string, au: string): StatistiquesActivite {
  const rdvs = lireRendezVous({ du, au });
  const { du: precedentDu, au: precedentAu } = periodePrecedente(du, au);

  const parStatut = Object.fromEntries(STATUTS_RDV.map((s) => [s, 0])) as Record<StatutRdv, number>;
  for (const r of rdvs) parStatut[r.statut] += 1;

  const parJour: StatistiquesActivite["parJour"] = [];
  for (let jour = du; jour <= au; jour = ajouterJours(jour, 1)) {
    if (jourDeSemaine(jour) === 7) continue; // clinique fermée le dimanche
    parJour.push({ jour, total: rdvs.filter((r) => jourIso(new Date(r.debut)) === jour).length });
  }

  const medecins = lireMedecins();
  const resume = (m: (typeof medecins)[number]): MedecinResume => ({ id: m.id, nom: m.nom, prenoms: m.prenoms, specialite: m.specialite });
  const parMedecin = medecins
    .map((m) => {
      const siens = rdvs.filter((r) => r.medecin.id === m.id);
      return { medecin: resume(m), actif: m.actif, total: siens.length, annules: siens.filter((r) => r.statut === "Annule").length };
    })
    .filter((x) => x.actif || x.total > 0)
    .sort((a, b) => b.total - a.total || a.medecin.nom.localeCompare(b.medecin.nom, "fr"))
    .map(({ medecin, total, annules }) => ({ medecin, total, annules }));

  return {
    du,
    au,
    total: rdvs.length,
    parStatut,
    periodePrecedente: { du: precedentDu, au: precedentAu, total: lireRendezVous({ du: precedentDu, au: precedentAu }).length },
    parJour,
    parMedecin,
    medecins: {
      actifs: medecins.filter((m) => m.actif).length,
      total: medecins.length,
      inactifs: medecins.filter((m) => !m.actif).map((m) => ({ medecin: resume(m), motif: m.motifInactivite ?? null })),
    },
    nouveauxPatients: lirePatients().filter((p) => {
      const jour = jourIso(new Date(p.creeLe));
      return jour >= du && jour <= au;
    }).length,
  };
}

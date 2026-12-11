import "server-only";
import { libelleInactivite } from "@/lib/medecins";
import { FUSEAU, ajouterJours, ecartJours, jourDeSemaine, jourIso } from "@/lib/horloge";
import { maintenantServeur } from "@/lib/server/horloge";
import { STATUTS_RDV, type MedecinResume, type RendezVous, type StatistiquesActivite, type StatutRdv } from "@/lib/types";
import { lireMedecins, lirePatients, lireRendezVous } from "./magasin";

/** Tranches horaires toujours présentes en vue Jour : de 08h à 16h (le dernier créneau commence avant 17h). */
const PREMIERE_HEURE = 8;
const DERNIERE_HEURE = 16;

const heureLocale = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: FUSEAU });

/** RDV d'un jour par tranche d'une heure (heure de début, fuseau d'Abidjan), tranches vides comprises. */
function repartirParHeure(rdvs: RendezVous[]): NonNullable<StatistiquesActivite["parHeure"]> {
  const heures = rdvs.map((r) => Number(heureLocale.format(new Date(r.debut))));
  const premiere = Math.min(PREMIERE_HEURE, ...heures);
  const derniere = Math.max(DERNIERE_HEURE, ...heures);
  const tranches: NonNullable<StatistiquesActivite["parHeure"]> = [];
  for (let h = premiere; h <= derniere; h += 1) {
    tranches.push({ heure: `${String(h).padStart(2, "0")}:00`, total: heures.filter((x) => x === h).length });
  }
  return tranches;
}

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
  const maintenant = maintenantServeur().getTime();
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
    aRenseigner: rdvs.filter((r) => r.statut === "Planifie" && Date.parse(r.debut) < maintenant).length,
    periodePrecedente: { du: precedentDu, au: precedentAu, total: lireRendezVous({ du: precedentDu, au: precedentAu }).length },
    parJour,
    parHeure: du === au ? repartirParHeure(rdvs) : null,
    parMedecin,
    medecins: {
      actifs: medecins.filter((m) => m.actif).length,
      total: medecins.length,
      inactifs: medecins.filter((m) => !m.actif).map((m) => ({ medecin: resume(m), motif: libelleInactivite(m) })),
    },
    nouveauxPatients: lirePatients().filter((p) => {
      const jour = jourIso(new Date(p.creeLe));
      return jour >= du && jour <= au;
    }).length,
  };
}

import { compterParStatut } from "@/components/rdv/DaySummary";
import { jourDeSemaine } from "@/lib/horloge";
import type { Medecin, RendezVous, StatutRdv } from "@/lib/types";

/*
 * Calculs du tableau de bord du secrétariat, à partir des RDV du jour (triés par début) et de « maintenant ».
 * Fonctions pures : aucune lecture d'horloge ni de réseau ici.
 */

export type Journee = {
  rdvs: RendezVous[];
  total: number;
  compteurs: Record<StatutRdv, number>;
  /** Premier RDV planifié, patient pas encore arrivé, dont la fin est après « maintenant ». */
  prochain: RendezVous | null;
  /** Les RDV planifiés suivants (arrivés ou non), hors prochain arrivant. */
  ensuite: RendezVous[];
  annulations: RendezVous[];
  /** Id du premier RDV qui commence après « maintenant » (la ligne « Maintenant » se place avant), sinon `null`. */
  premierApresMaintenant: string | null;
};

const NOMBRE_ENSUITE = 2;

export function resumerJournee(rdvs: RendezVous[], maintenant: Date): Journee {
  const t = maintenant.getTime();
  const aVenir = rdvs.filter((r) => r.statut === "Planifie" && Date.parse(r.fin) > t);
  const prochain = aVenir.find((r) => !r.arriveLe) ?? null;
  return {
    rdvs,
    total: rdvs.length,
    compteurs: compterParStatut(rdvs),
    prochain,
    ensuite: aVenir.filter((r) => r.id !== prochain?.id).slice(0, NOMBRE_ENSUITE),
    annulations: rdvs.filter((r) => r.statut === "Annule"),
    premierApresMaintenant: rdvs.find((r) => Date.parse(r.debut) > t)?.id ?? null,
  };
}

/**
 * Médecins en consultation ce jour : actifs, avec une plage horaire ce jour de la semaine,
 * et leur nombre de RDV non annulés.
 */
export function medecinsPresents(medecins: Medecin[], rdvs: RendezVous[], jour: string): { medecin: Medecin; nombreRdv: number }[] {
  const jourSemaine = jourDeSemaine(jour);
  return medecins
    .filter((m) => m.actif && m.horaires.some((h) => h.jour === jourSemaine))
    .map((medecin) => ({
      medecin,
      nombreRdv: rdvs.filter((r) => r.medecin.id === medecin.id && r.statut !== "Annule").length,
    }));
}

import { formatHeure } from "@/lib/format";
import { jourDeSemaine } from "@/lib/horloge";
import type { HistoriquePatient, Medecin, RendezVous } from "@/lib/types";

/*
 * Calculs de « Ma journée » (tableau de bord du médecin), à partir de ses RDV du jour (triés par début),
 * de sa fiche (horaires, durée de créneau) et de « maintenant ». Fonctions pures : ni horloge ni réseau ici.
 */

export type ElementJournee =
  | { type: "rdv"; rdv: RendezVous }
  /** Créneau de la plage horaire sans aucun RDV (un RDV annulé occupe encore sa ligne). */
  | { type: "libre"; debut: string }
  /** Entre deux plages horaires : « 12h00 », « 14h00 ». */
  | { type: "pause"; debut: string; fin: string }
  | { type: "maintenant" };

export type JourneeMedecin = {
  rdvs: RendezVous[];
  /** Tous les RDV du jour, annulés compris (« 10 RDV »). */
  total: number;
  libres: number;
  /** Liste chronologique : RDV, créneaux libres, pause, ligne « Maintenant ». */
  elements: ElementJournee[];
  /** Premier RDV planifié pas encore terminé, patient arrivé ou non. */
  prochain: RendezVous | null;
  tuiles: { honores: number; restants: number; absentsAnnules: number };
};

/**
 * Instant d'une heure « 08:30 » un jour donné. Abidjan est en UTC+0 toute l'année (sans heure d'été) :
 * l'heure locale est l'heure UTC, comme dans les horaires de l'API.
 */
function instantDuJour(jour: string, heure: string): number {
  return Date.parse(`${jour}T${heure}:00Z`);
}

export function construireJournee(rdvs: RendezVous[], medecin: Medecin | null, jour: string, maintenant: Date): JourneeMedecin {
  const elements: { t: number; ordre: number; e: ElementJournee }[] = rdvs.map((rdv) => ({ t: Date.parse(rdv.debut), ordre: 1, e: { type: "rdv", rdv } }));

  let libres = 0;
  if (medecin) {
    const duree = medecin.dureeCreneau * 60_000;
    const plages = medecin.horaires
      .filter((h) => h.jour === jourDeSemaine(jour))
      .sort((a, b) => a.debut.localeCompare(b.debut));
    plages.forEach((plage, i) => {
      const fin = instantDuJour(jour, plage.fin);
      for (let t = instantDuJour(jour, plage.debut); t + duree <= fin; t += duree) {
        const occupe = rdvs.some((r) => Date.parse(r.debut) < t + duree && Date.parse(r.fin) > t);
        if (!occupe) {
          libres += 1;
          elements.push({ t, ordre: 1, e: { type: "libre", debut: new Date(t).toISOString() } });
        }
      }
      const suivante = plages[i + 1];
      if (suivante) {
        elements.push({ t: fin, ordre: 0, e: { type: "pause", debut: formatHeure(new Date(fin)), fin: formatHeure(new Date(instantDuJour(jour, suivante.debut))) } });
      }
    });
  }

  elements.sort((a, b) => a.t - b.t || a.ordre - b.ordre);
  const liste = elements.map((x) => x.e);
  // « Maintenant » juste avant le premier élément qui commence après maintenant (en fin de liste sinon).
  const index = elements.findIndex((x) => x.t > maintenant.getTime());
  if (liste.length > 0) liste.splice(index === -1 ? liste.length : index, 0, { type: "maintenant" });

  const compte = (statuts: RendezVous["statut"][]) => rdvs.filter((r) => statuts.includes(r.statut)).length;
  return {
    rdvs,
    total: rdvs.length,
    libres,
    elements: liste,
    prochain: rdvs.find((r) => r.statut === "Planifie" && Date.parse(r.fin) > maintenant.getTime()) ?? null,
    tuiles: { honores: compte(["Honore"]), restants: compte(["Planifie"]), absentsAnnules: compte(["Absent", "Annule"]) },
  };
}

/**
 * Visite honorée précédant un RDV : la plus récente commencée avant lui, dans l'historique reçu
 * (périmètre de l'appelant). `undefined` tant que l'historique n'est pas chargé, `null` s'il n'y en a pas.
 */
export function visitePrecedente(historique: HistoriquePatient | undefined, rdv: RendezVous): RendezVous | null | undefined {
  if (!historique) return undefined;
  return historique.rendezVous.find((r) => r.id !== rdv.id && r.statut === "Honore" && r.debut < rdv.debut) ?? null;
}

/** « 10 RDV · 2 créneaux libres » */
export function resumeJournee(j: Pick<JourneeMedecin, "total" | "libres">): string {
  return `${j.total} RDV · ${j.libres} créneau${j.libres > 1 ? "x" : ""} libre${j.libres > 1 ? "s" : ""}`;
}

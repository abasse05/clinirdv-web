import { ajouterJours, jourDeSemaine, jourIso } from "./horloge";
import type { Medecin, RendezVous } from "./types";

/*
 * Calculs de l'écran Agenda (vues jour et semaine), à partir des RDV d'une période, des fiches des médecins
 * affichés (horaires, durée de créneau) et de « maintenant ». Fonctions pures : ni horloge ni réseau ici.
 *
 * Règles (décision du 2026-12-10) :
 * - un créneau est libre pour un médecin s'il est dans ses horaires et qu'aucun RDV non annulé ne le chevauche :
 *   le créneau d'un RDV annulé redevient libre, comme côté API (`creneauOccupe`) ;
 * - plusieurs médecins affichés (« Tous ») : une heure est libre si au moins un médecin y est libre.
 * Abidjan est en UTC+0 toute l'année : l'heure locale des horaires est l'heure UTC.
 */

export const VUES_AGENDA = ["jour", "semaine"] as const;
export type VueAgenda = (typeof VUES_AGENDA)[number];
export const VUE_AGENDA_DEFAUT: VueAgenda = "jour";
export const VUE_AGENDA_LIBELLES: Record<VueAgenda, string> = { jour: "Jour", semaine: "Semaine" };

/** Vue lue dans l'URL ; `null` si absente ou inconnue. */
export function lireVueAgenda(valeur: string | null | undefined): VueAgenda | null {
  return VUES_AGENDA.find((v) => v === valeur) ?? null;
}

const MINUTE = 60_000;

/** Minutes depuis minuit d'une heure « 08:30 ». */
function minutes(heure: string): number {
  return Number(heure.slice(0, 2)) * 60 + Number(heure.slice(3, 5));
}

/** Instant (ms) d'un jour ISO à `m` minutes après minuit. */
function instant(jour: string, m: number): number {
  return Date.parse(`${jour}T00:00:00Z`) + m * MINUTE;
}

/** Minutes depuis minuit (Abidjan) d'un instant ISO. */
function minutesDe(iso: string): number {
  const d = new Date(iso);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

type Intervalle = { debut: number; fin: number };

/** Plages de consultation d'un médecin actif un jour donné, en minutes, triées. */
function plagesDuJour(medecin: Medecin, jour: string): Intervalle[] {
  if (!medecin.actif) return [];
  const js = jourDeSemaine(jour);
  return medecin.horaires
    .filter((h) => h.jour === js)
    .map((h) => ({ debut: minutes(h.debut), fin: minutes(h.fin) }))
    .sort((a, b) => a.debut - b.debut);
}

/** Union d'intervalles (fusion des chevauchements et des intervalles contigus), triée. */
function fusionner(intervalles: Intervalle[]): Intervalle[] {
  const tries = [...intervalles].sort((a, b) => a.debut - b.debut);
  const union: Intervalle[] = [];
  for (const i of tries) {
    const dernier = union.at(-1);
    if (dernier && i.debut <= dernier.fin) dernier.fin = Math.max(dernier.fin, i.fin);
    else union.push({ ...i });
  }
  return union;
}

/** Trous entre les intervalles d'une union triée : les pauses. */
function trous(union: Intervalle[]): Intervalle[] {
  return union.slice(1).map((i, k) => ({ debut: union[k].fin, fin: i.debut }));
}

/** RDV d'un jour (fuseau d'Abidjan). */
export function rdvsDuJour(rdvs: RendezVous[], jour: string): RendezVous[] {
  return rdvs.filter((r) => jourIso(new Date(r.debut)) === jour);
}

/**
 * Débuts (ISO) des créneaux libres d'un médecin un jour donné : créneaux de ses horaires qu'aucun de ses RDV
 * non annulés ne chevauche. Médecin inactif ou sans horaires ce jour : aucun.
 */
export function creneauxLibres(medecin: Medecin, jour: string, rdvs: RendezVous[]): string[] {
  const occupes = rdvs.filter((r) => r.medecin.id === medecin.id && r.statut !== "Annule");
  const duree = medecin.dureeCreneau * MINUTE;
  const libres: string[] = [];
  if (duree <= 0) return libres;
  for (const plage of plagesDuJour(medecin, jour)) {
    const fin = instant(jour, plage.fin);
    for (let t = instant(jour, plage.debut); t + duree <= fin; t += duree) {
      if (!occupes.some((r) => Date.parse(r.debut) < t + duree && Date.parse(r.fin) > t)) libres.push(new Date(t).toISOString());
    }
  }
  return libres;
}

/** Heure libre pour au moins un médecin affiché. */
export type CreneauLibre = { debut: string; medecinIds: string[] };

/** Créneaux libres d'un jour, regroupés par heure de début (au moins un médecin libre), triés. */
export function libresDuJour(medecins: Medecin[], jour: string, rdvs: RendezVous[]): CreneauLibre[] {
  const parDebut = new Map<string, string[]>();
  for (const m of medecins) {
    for (const debut of creneauxLibres(m, jour, rdvs)) parDebut.set(debut, [...(parDebut.get(debut) ?? []), m.id]);
  }
  return [...parDebut.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([debut, medecinIds]) => ({ debut, medecinIds }));
}

/** Nombre de créneaux libres, médecin par médecin. */
export function compterLibres(libres: CreneauLibre[]): number {
  return libres.reduce((n, c) => n + c.medecinIds.length, 0);
}

/* ------------------------------------------------------------------ */
/* Vue jour                                                            */
/* ------------------------------------------------------------------ */

export type ElementJour =
  | { type: "rdv"; rdv: RendezVous }
  | { type: "libre"; creneau: CreneauLibre }
  /** Entre deux plages (union des horaires des médecins affichés) : instants ISO. */
  | { type: "pause"; debut: string; fin: string }
  | { type: "maintenant" };

export type JourAgenda = {
  jour: string;
  /** RDV du jour, annulés compris. */
  rdvs: RendezVous[];
  libres: CreneauLibre[];
  /** Au moins un médecin affiché consulte ce jour. */
  consultation: boolean;
  /** Liste chronologique ; « Maintenant » seulement le jour même. */
  elements: ElementJour[];
};

/**
 * Journée d'agenda : RDV du jour (triés), créneaux libres, pauses et ligne « Maintenant ».
 * À une même heure, le RDV (annulé par exemple) précède le créneau libre ; une pause précède ce qui la suit.
 */
export function construireJourAgenda(rdvs: RendezVous[], medecins: Medecin[], jour: string, maintenant: Date): JourAgenda {
  const duJour = rdvsDuJour(rdvs, jour).sort((a, b) => a.debut.localeCompare(b.debut));
  const libres = libresDuJour(medecins, jour, duJour);
  const union = fusionner(medecins.flatMap((m) => plagesDuJour(m, jour)));

  const lignes: { t: number; ordre: number; e: ElementJour }[] = [
    ...duJour.map((rdv) => ({ t: Date.parse(rdv.debut), ordre: 1, e: { type: "rdv", rdv } as ElementJour })),
    ...libres.map((creneau) => ({ t: Date.parse(creneau.debut), ordre: 2, e: { type: "libre", creneau } as ElementJour })),
    ...trous(union).map((p) => ({
      t: instant(jour, p.debut),
      ordre: 0,
      e: { type: "pause", debut: new Date(instant(jour, p.debut)).toISOString(), fin: new Date(instant(jour, p.fin)).toISOString() } as ElementJour,
    })),
  ];
  lignes.sort((a, b) => a.t - b.t || a.ordre - b.ordre);

  const elements = lignes.map((l) => l.e);
  if (elements.length > 0 && jourIso(maintenant) === jour) {
    // Juste avant le premier élément qui commence après maintenant (en fin de liste sinon).
    const index = lignes.findIndex((l) => l.t > maintenant.getTime());
    elements.splice(index === -1 ? elements.length : index, 0, { type: "maintenant" });
  }

  return { jour, rdvs: duJour, libres, consultation: union.length > 0, elements };
}

/* ------------------------------------------------------------------ */
/* Vue semaine                                                         */
/* ------------------------------------------------------------------ */

export type CelluleSemaine = {
  /** RDV qui commencent à cette heure ce jour-là (plusieurs si plusieurs médecins). */
  rdvs: RendezVous[];
  /** Créneau libre à cette heure (au moins un médecin), sinon `null`. */
  libre: CreneauLibre | null;
  /** Aucun médecin affiché ne consulte à cette heure ce jour-là, et aucun RDV n'y commence. */
  ferme: boolean;
};

export type LigneSemaine =
  /** `debut` : instant ISO de l'heure, le lundi (pour l'afficher) ; une cellule par jour, du lundi au samedi. */
  | { type: "heure"; debut: string; cellules: CelluleSemaine[] }
  /** Heures où aucun médecin affiché ne consulte, quel que soit le jour : instants ISO, le lundi. */
  | { type: "pause"; debut: string; fin: string };

export type SemaineAgenda = {
  /** `nombreLibres` : créneaux libres, médecin par médecin (deux médecins libres à 08h00 comptent pour deux). */
  jours: { jour: string; nombreRdv: number; nombreLibres: number; consultation: boolean }[];
  lignes: LigneSemaine[];
};

/**
 * Grille de la semaine (lundi `du` → samedi) : une ligne par heure de début (créneaux des horaires des médecins
 * affichés, et RDV hors créneau), une pause là où aucun ne consulte, quel que soit le jour.
 */
export function construireSemaineAgenda(rdvs: RendezVous[], medecins: Medecin[], du: string): SemaineAgenda {
  const jours = Array.from({ length: 6 }, (_, i) => ajouterJours(du, i));
  const parJour = jours.map((jour) => {
    const duJour = rdvsDuJour(rdvs, jour).sort((a, b) => a.debut.localeCompare(b.debut));
    const plages = medecins.flatMap((m) => plagesDuJour(m, jour));
    return { jour, rdvs: duJour, libres: libresDuJour(medecins, jour, duJour), plages };
  });

  // Heures de la grille : début de chaque créneau des horaires (libre ou non), et début de chaque RDV.
  const heures = new Set<number>();
  for (const m of medecins) {
    for (const jour of jours) {
      for (const p of plagesDuJour(m, jour)) {
        for (let t = p.debut; m.dureeCreneau > 0 && t + m.dureeCreneau <= p.fin; t += m.dureeCreneau) heures.add(t);
      }
    }
  }
  for (const j of parJour) for (const r of j.rdvs) heures.add(minutesDe(r.debut));

  const lignes: { t: number; ordre: number; ligne: LigneSemaine }[] = [...heures].map((t) => ({
    t,
    ordre: 1,
    ligne: {
      type: "heure",
      debut: new Date(instant(du, t)).toISOString(),
      cellules: parJour.map((j) => {
        const rdvsIci = j.rdvs.filter((r) => minutesDe(r.debut) === t);
        const libre = j.libres.find((c) => minutesDe(c.debut) === t) ?? null;
        const consulte = j.plages.some((p) => p.debut <= t && t < p.fin);
        return { rdvs: rdvsIci, libre, ferme: !consulte && rdvsIci.length === 0 };
      }),
    },
  }));
  const union = fusionner(parJour.flatMap((j) => j.plages));
  for (const p of trous(union)) {
    lignes.push({
      t: p.debut,
      ordre: 0,
      ligne: { type: "pause", debut: new Date(instant(du, p.debut)).toISOString(), fin: new Date(instant(du, p.fin)).toISOString() },
    });
  }
  lignes.sort((a, b) => a.t - b.t || a.ordre - b.ordre);

  return {
    jours: parJour.map((j) => ({ jour: j.jour, nombreRdv: j.rdvs.length, nombreLibres: compterLibres(j.libres), consultation: j.plages.length > 0 })),
    lignes: lignes.map((l) => l.ligne),
  };
}

/* ------------------------------------------------------------------ */
/* Liens                                                               */
/* ------------------------------------------------------------------ */

export const ROUTE_AGENDA = "/agenda";
export const ROUTE_NOUVEAU_RDV = "/rendez-vous/nouveau";

export type EtatAgenda = { date: string; vue: VueAgenda; medecin: string | null; rdv: string | null };

/** « /agenda?date=2026-12-07&vue=semaine&medecin=m-bf&rdv=r-001 » (paramètres vides omis). */
export function lienAgenda({ date, vue, medecin, rdv }: EtatAgenda): string {
  const params = new URLSearchParams({ date, vue });
  if (medecin) params.set("medecin", medecin);
  if (rdv) params.set("rdv", rdv);
  return `${ROUTE_AGENDA}?${params}`;
}

/**
 * Prise de RDV sur un créneau libre : « /rendez-vous/nouveau?debut=… », avec `medecin` quand un seul médecin
 * est libre à cette heure (sinon l'écran de prise de RDV fera choisir), et `retour` (page où revenir après).
 */
export function lienReservation(creneau: CreneauLibre, retour?: string | null): string {
  const params = new URLSearchParams();
  if (creneau.medecinIds.length === 1) params.set("medecin", creneau.medecinIds[0]);
  params.set("debut", creneau.debut);
  if (retour) params.set("retour", retour);
  return `${ROUTE_NOUVEAU_RDV}?${params}`;
}

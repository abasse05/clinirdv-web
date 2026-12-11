import { ajouterJours, ecartJours, jourDeSemaine, jourIso } from "./horloge";
import type { Creneau, Medecin, RaisonRefus, RendezVous } from "./types";

/*
 * Règles du créneau demandé, à la création d'un RDV et à sa reprogrammation (même médecin).
 * Partagées par les routes BFF (mode démo) et par l'assistant de prise de RDV : les deux appliquent exactement
 * les mêmes règles. Fonctions pures : « maintenant » est toujours passé en paramètre.
 * Contrat côté API .NET : docs/api/regles-rendez-vous.md (§ 12 et 13). Tests : lib/regles-creneau.test.ts.
 *
 * Un créneau réservable :
 * - médecin actif ;
 * - début strictement après maintenant (un créneau qui commence maintenant est déjà passé) ;
 * - jamais le dimanche (clinique fermée) ;
 * - au plus `RESERVATION_MAX_JOURS` jours après aujourd'hui (le 90ᵉ jour est permis, le 91ᵉ refusé) ;
 * - un début de créneau de la grille du médecin : dans une de ses plages horaires du jour, aligné sur
 *   `dureeCreneau` à partir du début de la plage, et fini avant la fin de la plage (donc jamais pendant la pause).
 * Puis, contrôlés à part (409) : aucun RDV non annulé du médecin ne chevauche le créneau ; aucun RDV non annulé
 * du patient non plus, quel que soit le médecin. Deux RDV bout à bout ne se chevauchent pas.
 * Abidjan est en UTC+0 toute l'année : l'heure locale des horaires est l'heure UTC.
 */

/** Un RDV se prend au plus 90 jours à l'avance (jour du RDV ≤ aujourd'hui + 90). */
export const RESERVATION_MAX_JOURS = 90;

/** Nombre de créneaux proposés quand le créneau demandé est pris (409 `creneau-pris`). */
export const NOMBRE_CRENEAUX_PROPOSES = 3;

const MINUTE = 60_000;

type MedecinCreneaux = Pick<Medecin, "id" | "actif" | "dureeCreneau" | "horaires">;
type RdvOccupant = Pick<RendezVous, "id" | "debut" | "fin" | "statut"> & { medecin: { id: string }; patient: { id: string } };

/** Minutes depuis minuit d'une heure « 08:30 ». */
function minutes(heure: string): number {
  return Number(heure.slice(0, 2)) * 60 + Number(heure.slice(3, 5));
}

/** Dernier jour réservable : aujourd'hui + 90 jours. */
export function dernierJourReservable(aujourdhui: string): string {
  return ajouterJours(aujourdhui, RESERVATION_MAX_JOURS);
}

/** Débuts (ms) des créneaux de la grille d'un médecin actif un jour donné, triés, sans doublon. */
function grilleDuJour(medecin: MedecinCreneaux, jour: string): number[] {
  if (!medecin.actif || medecin.dureeCreneau <= 0) return [];
  const js = jourDeSemaine(jour);
  const minuit = Date.parse(`${jour}T00:00:00Z`);
  const debuts = new Set<number>();
  for (const plage of medecin.horaires.filter((h) => h.jour === js)) {
    const fin = minutes(plage.fin);
    for (let m = minutes(plage.debut); m + medecin.dureeCreneau <= fin; m += medecin.dureeCreneau) debuts.add(minuit + m * MINUTE);
  }
  return [...debuts].sort((a, b) => a - b);
}

/** Fin (ISO) d'un créneau qui commence à `debut` : début + `dureeCreneau`. */
export function finCreneau(medecin: Pick<Medecin, "dureeCreneau">, debut: string): string {
  return new Date(Date.parse(debut) + medecin.dureeCreneau * MINUTE).toISOString();
}

/**
 * Le créneau peut-il être demandé ? Renvoie la première règle qui le refuse, dans cet ordre :
 * `medecin-inactif`, `creneau-passe`, `creneau-dimanche`, `creneau-trop-loin`, `creneau-hors-horaires` ; sinon `null`.
 * L'occupation (RDV du médecin, du patient) se contrôle ensuite (`rdvSurCreneau`, `rdvDuPatientSurCreneau`).
 */
export function refusCreneau(medecin: MedecinCreneaux, debut: string, maintenant: Date): RaisonRefus | null {
  if (!medecin.actif) return "medecin-inactif";
  const t = Date.parse(debut);
  if (t <= maintenant.getTime()) return "creneau-passe";
  const jour = jourIso(new Date(t));
  if (jourDeSemaine(jour) === 7) return "creneau-dimanche";
  if (ecartJours(jourIso(maintenant), jour) > RESERVATION_MAX_JOURS) return "creneau-trop-loin";
  if (!grilleDuJour(medecin, jour).includes(t)) return "creneau-hors-horaires";
  return null;
}

const chevauche = (r: Pick<RendezVous, "debut" | "fin">, debut: number, fin: number) => Date.parse(r.debut) < fin && Date.parse(r.fin) > debut;

/** RDV non annulé du médecin qui chevauche [debut, fin[ (hors `saufId`), ou `null`. */
export function rdvSurCreneau<R extends RdvOccupant>(medecinId: string, debut: string, fin: string, rdvs: readonly R[], saufId?: string): R | null {
  const d = Date.parse(debut);
  const f = Date.parse(fin);
  return rdvs.find((r) => r.id !== saufId && r.medecin.id === medecinId && r.statut !== "Annule" && chevauche(r, d, f)) ?? null;
}

/** RDV non annulé du patient, avec n'importe quel médecin, qui chevauche [debut, fin[ (hors `saufId`), ou `null`. */
export function rdvDuPatientSurCreneau<R extends RdvOccupant>(patientId: string, debut: string, fin: string, rdvs: readonly R[], saufId?: string): R | null {
  const d = Date.parse(debut);
  const f = Date.parse(fin);
  return rdvs.find((r) => r.id !== saufId && r.patient.id === patientId && r.statut !== "Annule" && chevauche(r, d, f)) ?? null;
}

/**
 * Tous les créneaux de la grille d'un médecin un jour donné, libres ou pris (`disponible`), pour `SlotPicker`.
 * Les créneaux passés restent dans la liste : `SlotPicker` les masque (prop `maintenant`).
 */
export function creneauxDuJour(medecin: MedecinCreneaux, jour: string, rdvs: readonly RdvOccupant[]): Creneau[] {
  const duree = medecin.dureeCreneau * MINUTE;
  return grilleDuJour(medecin, jour).map((t) => {
    const debut = new Date(t).toISOString();
    const fin = new Date(t + duree).toISOString();
    return { debut, fin, disponible: !rdvSurCreneau(medecin.id, debut, fin, rdvs) };
  });
}

/**
 * Prochains créneaux libres et réservables du médecin à partir de `apartir` (inclus) : jamais passés ni le dimanche,
 * au plus 90 jours après aujourd'hui, et au plus jusqu'au jour `au` s'il est donné (données chargées côté écran).
 * Sert aux propositions d'un 409 `creneau-pris` (les 3 suivants le créneau demandé) et au « premier créneau libre ».
 */
export function prochainsCreneauxLibres(
  medecin: MedecinCreneaux,
  apartir: string,
  rdvs: readonly RdvOccupant[],
  maintenant: Date,
  { nombre = NOMBRE_CRENEAUX_PROPOSES, au }: { nombre?: number; au?: string } = {},
): Creneau[] {
  const resultat: Creneau[] = [];
  if (!medecin.actif || nombre <= 0) return resultat;
  const debut = Math.max(Date.parse(apartir), maintenant.getTime() + 1);
  const limite = dernierJourReservable(jourIso(maintenant));
  const dernier = au && au < limite ? au : limite;
  const mesRdvs = rdvs.filter((r) => r.medecin.id === medecin.id && r.statut !== "Annule");
  for (let jour = jourIso(new Date(debut)); jour <= dernier; jour = ajouterJours(jour, 1)) {
    if (jourDeSemaine(jour) === 7) continue;
    for (const c of creneauxDuJour(medecin, jour, mesRdvs)) {
      if (c.disponible && Date.parse(c.debut) >= debut) {
        resultat.push(c);
        if (resultat.length === nombre) return resultat;
      }
    }
  }
  return resultat;
}

/** Premier créneau libre et réservable du médecin après maintenant, jusqu'au jour `au` ; sinon `null`. */
export function premierCreneauLibre(medecin: MedecinCreneaux, rdvs: readonly RdvOccupant[], maintenant: Date, au: string): Creneau | null {
  return prochainsCreneauxLibres(medecin, maintenant.toISOString(), rdvs, maintenant, { nombre: 1, au })[0] ?? null;
}

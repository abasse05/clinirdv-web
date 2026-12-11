import { describe, expect, it } from "vitest";
import {
  DELAI_RESTAURATION_MS,
  MESSAGES_REFUS,
  refusAnnulation,
  refusArrivee,
  refusReprogrammation,
  refusRestauration,
  refusStatut,
  type ChangementRestaurable,
} from "./regles-rdv";
import { RAISONS_REFUS, type RaisonRefus, type RendezVous, type StatutRdv } from "./types";

/* « Maintenant » : lundi 7 décembre 2026, 09h20 (Abidjan = UTC). */
const MAINTENANT = new Date("2026-12-07T09:20:00Z");
const AUJOURDHUI = "2026-12-07";

type Rdv = Pick<RendezVous, "statut" | "debut" | "fin" | "arriveLe">;
const rdv = (debut: string, fin: string, champs: Partial<Rdv> = {}): Rdv => ({ statut: "Planifie", debut, fin, arriveLe: null, ...champs });
const arrive = (r: Rdv): Rdv => ({ ...r, arriveLe: "2026-12-07T08:50:00Z" });

const A_VENIR = rdv("2026-12-07T10:00:00Z", "2026-12-07T10:30:00Z");
const EN_COURS = rdv("2026-12-07T09:00:00Z", "2026-12-07T09:30:00Z");
const PASSE = rdv("2026-12-07T08:00:00Z", "2026-12-07T08:30:00Z");
const DEBUT_MAINTENANT = rdv("2026-12-07T09:20:00Z", "2026-12-07T09:50:00Z");
const DEBUT_DANS_1_MS = rdv("2026-12-07T09:20:00.001Z", "2026-12-07T09:50:00Z");
const FIN_MAINTENANT = rdv("2026-12-07T08:50:00Z", "2026-12-07T09:20:00Z");
const FIN_DANS_1_MS = rdv("2026-12-07T08:50:00Z", "2026-12-07T09:20:00.001Z");

const NON_PLANIFIES: StatutRdv[] = ["Honore", "Annule", "Absent"];

describe("refusStatut — Honoré", () => {
  it.each(NON_PLANIFIES)("RDV %s → statut-non-planifie, même commencé et patient arrivé", (statut) => {
    expect(refusStatut(arrive({ ...PASSE, statut }), "Honore", MAINTENANT)).toBe("statut-non-planifie");
  });

  it.each<[string, RaisonRefus | null, Rdv]>([
    ["à venir, patient non arrivé", "pas-commence", A_VENIR],
    ["début dans 1 ms", "pas-commence", DEBUT_DANS_1_MS],
    ["début = maintenant (cas limite)", null, DEBUT_MAINTENANT],
    ["en cours", null, EN_COURS],
    ["passé, statut à renseigner", null, PASSE],
    ["à venir, patient déjà en salle d’attente (consultation avancée)", null, arrive(A_VENIR)],
    ["en cours, patient arrivé", null, arrive(EN_COURS)],
  ])("%s → %s", (_, attendu, r) => {
    expect(refusStatut(r, "Honore", MAINTENANT)).toBe(attendu);
  });
});

describe("refusStatut — Absent", () => {
  it.each(NON_PLANIFIES)("RDV %s → statut-non-planifie", (statut) => {
    expect(refusStatut({ ...PASSE, statut }, "Absent", MAINTENANT)).toBe("statut-non-planifie");
  });

  it.each<[string, RaisonRefus | null, Rdv]>([
    ["à venir", "pas-commence", A_VENIR],
    ["début dans 1 ms", "pas-commence", DEBUT_DANS_1_MS],
    ["début = maintenant (cas limite)", null, DEBUT_MAINTENANT],
    ["en cours, patient non arrivé", null, EN_COURS],
    ["passé, patient non arrivé", null, PASSE],
    ["en cours, patient arrivé", "patient-arrive", arrive(EN_COURS)],
    ["à venir, patient arrivé (l’arrivée l’emporte sur « pas commencé »)", "patient-arrive", arrive(A_VENIR)],
  ])("%s → %s", (_, attendu, r) => {
    expect(refusStatut(r, "Absent", MAINTENANT)).toBe(attendu);
  });
});

describe("refusAnnulation", () => {
  it.each(NON_PLANIFIES)("RDV %s → statut-non-planifie", (statut) => {
    expect(refusAnnulation({ ...A_VENIR, statut }, MAINTENANT)).toBe("statut-non-planifie");
  });

  it.each<[string, RaisonRefus | null, Rdv]>([
    ["à venir", null, A_VENIR],
    ["en cours, patient non arrivé", null, EN_COURS],
    ["fin dans 1 ms", null, FIN_DANS_1_MS],
    ["fin = maintenant (cas limite)", "rdv-termine", FIN_MAINTENANT],
    ["passé", "rdv-termine", PASSE],
    ["passé, patient arrivé (« terminé » l’emporte)", "rdv-termine", arrive(PASSE)],
    ["en cours, patient arrivé", "patient-arrive", arrive(EN_COURS)],
    ["à venir, patient arrivé", "patient-arrive", arrive(A_VENIR)],
  ])("%s → %s", (_, attendu, r) => {
    expect(refusAnnulation(r, MAINTENANT)).toBe(attendu);
  });
});

describe("refusArrivee", () => {
  type R = Pick<RendezVous, "statut" | "debut" | "arriveLe">;
  const DU_JOUR: R = { statut: "Planifie", debut: "2026-12-07T10:00:00Z", arriveLe: null };
  const ARRIVE: R = { ...DU_JOUR, arriveLe: "2026-12-07T09:10:00Z" };

  it.each(NON_PLANIFIES)("RDV %s → statut-non-planifie, même d’un autre jour", (statut) => {
    expect(refusArrivee({ ...DU_JOUR, statut, debut: "2026-12-08T10:00:00Z" }, true, AUJOURDHUI)).toBe("statut-non-planifie");
  });

  it.each<[string, RaisonRefus | null, R, boolean]>([
    ["noter l’arrivée, RDV du jour", null, DU_JOUR, true],
    ["retirer l’arrivée notée", null, ARRIVE, false],
    ["noter une arrivée déjà notée", "deja-arrive", ARRIVE, true],
    ["retirer une arrivée non notée", "non-arrive", DU_JOUR, false],
    ["RDV à 23h59:59 le jour même", null, { ...DU_JOUR, debut: "2026-12-07T23:59:59Z" }, true],
    ["RDV à 00h00 le lendemain", "pas-aujourdhui", { ...DU_JOUR, debut: "2026-12-08T00:00:00Z" }, true],
    ["RDV la veille à 23h59", "pas-aujourdhui", { ...DU_JOUR, debut: "2026-12-06T23:59:00Z" }, true],
    ["instant à +01:00 qui tombe le jour même à Abidjan", null, { ...DU_JOUR, debut: "2026-12-08T00:30:00+01:00" }, true],
    ["autre jour l’emporte sur « déjà arrivé »", "pas-aujourdhui", { ...ARRIVE, debut: "2026-12-08T10:00:00Z" }, true],
  ])("%s → %s", (_, attendu, r, arrivee) => {
    expect(refusArrivee(r, arrivee, AUJOURDHUI)).toBe(attendu);
  });
});

describe("refusRestauration", () => {
  const T0 = Date.parse("2026-12-07T09:20:00Z");
  const CHANGEMENT: ChangementRestaurable = { auteurId: "u-ya", faitLe: T0, versionApres: "v2" };
  const ANNULE: Pick<RendezVous, "statut" | "version"> = { statut: "Annule", version: "v2" };
  const contexte = (champs: Partial<{ auteurId: string; maintenantMs: number; creneauPris: boolean }> = {}) => ({
    auteurId: "u-ya",
    maintenantMs: T0 + 60_000,
    creneauPris: false,
    ...champs,
  });

  it.each<[string, RaisonRefus | null, Pick<RendezVous, "statut" | "version">, ChangementRestaurable | null, ReturnType<typeof contexte>]>([
    ["annulation par son auteur, 1 min après", null, ANNULE, CHANGEMENT, contexte()],
    ["Honoré, même avec le créneau pris", null, { statut: "Honore", version: "v2" }, CHANGEMENT, contexte({ creneauPris: true })],
    ["Absent", null, { statut: "Absent", version: "v2" }, CHANGEMENT, contexte()],
    ["aucun changement mémorisé", "aucun-changement", ANNULE, null, contexte()],
    ["RDV redevenu planifié", "aucun-changement", { statut: "Planifie", version: "v2" }, CHANGEMENT, contexte()],
    ["RDV modifié depuis (autre version)", "aucun-changement", { statut: "Annule", version: "v3" }, CHANGEMENT, contexte()],
    ["autre auteur", "restauration-autre-auteur", ANNULE, CHANGEMENT, contexte({ auteurId: "u-ks" })],
    ["exactement 5 min après (cas limite)", null, ANNULE, CHANGEMENT, contexte({ maintenantMs: T0 + DELAI_RESTAURATION_MS })],
    ["5 min + 1 ms après", "restauration-expiree", ANNULE, CHANGEMENT, contexte({ maintenantMs: T0 + DELAI_RESTAURATION_MS + 1 })],
    ["annulation dont le créneau est repris", "creneau-repris", ANNULE, CHANGEMENT, contexte({ creneauPris: true })],
    ["autre auteur l’emporte sur « expiré »", "restauration-autre-auteur", ANNULE, CHANGEMENT, contexte({ auteurId: "u-ks", maintenantMs: T0 + 3_600_000 })],
    ["expiré l’emporte sur « créneau repris »", "restauration-expiree", ANNULE, CHANGEMENT, contexte({ maintenantMs: T0 + 3_600_000, creneauPris: true })],
  ])("%s → %s", (_, attendu, r, changement, ctx) => {
    expect(refusRestauration(r, changement, ctx)).toBe(attendu);
  });

  it("délai de restauration : 5 minutes", () => {
    expect(DELAI_RESTAURATION_MS).toBe(5 * 60_000);
  });
});

describe("refusReprogrammation", () => {
  it.each(NON_PLANIFIES)("RDV %s → statut-non-planifie", (statut) => {
    expect(refusReprogrammation({ ...A_VENIR, statut }, MAINTENANT)).toBe("statut-non-planifie");
  });

  it.each<[string, RaisonRefus | null, Rdv]>([
    ["à venir", null, A_VENIR],
    ["début dans 1 ms", null, DEBUT_DANS_1_MS],
    ["début = maintenant (cas limite)", "rdv-commence", DEBUT_MAINTENANT],
    ["en cours", "rdv-commence", EN_COURS],
    ["passé", "rdv-commence", PASSE],
    ["à venir, patient arrivé", "patient-arrive", arrive(A_VENIR)],
    ["commencé l’emporte sur « patient arrivé »", "rdv-commence", arrive(EN_COURS)],
  ])("%s → %s", (_, attendu, r) => {
    expect(refusReprogrammation(r, MAINTENANT)).toBe(attendu);
  });

  it("statut l’emporte sur « commencé »", () => {
    expect(refusReprogrammation({ ...PASSE, statut: "Honore" }, MAINTENANT)).toBe("statut-non-planifie");
  });
});

describe("MESSAGES_REFUS", () => {
  it.each(RAISONS_REFUS)("%s a une phrase française", (raison) => {
    expect(MESSAGES_REFUS[raison]).toMatch(/^[A-ZÀ-Ý].+\.$/);
  });

  it("pas de raison sans phrase, ni de phrase sans raison", () => {
    expect(Object.keys(MESSAGES_REFUS).sort()).toEqual([...RAISONS_REFUS].sort());
  });
});

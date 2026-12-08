import { describe, expect, it } from "vitest";
import { formatVariation } from "./format";
import { OBJECTIF_TAUX_ANNULATION, evolution, objectifDepasse, regrouperParSemaine, tauxAnnulation, type Evolution } from "./statistiques";

const AUJOURDHUI = "2026-12-07";
const stats = (du: string, au: string, total: number, precedent: number) => ({
  du,
  au,
  total,
  periodePrecedente: { du: "", au: "", total: precedent },
});
const enTexte = (e: Evolution) => (e.etat === "variation" ? formatVariation(e.valeur) : e.etat);

describe("evolution", () => {
  it.each<[string, ReturnType<typeof stats>, "jour" | "semaine" | "mois", string, string]>([
    ["décembre (en cours) → mois-en-cours", stats("2026-12-01", "2026-12-31", 154, 250), "mois", AUJOURDHUI, "mois-en-cours"],
    ["novembre (passé, octobre vide) → aucun-precedent", stats("2026-11-01", "2026-11-30", 222, 0), "mois", AUJOURDHUI, "aucun-precedent"],
    ["janvier 2027 → mois-a-venir", stats("2027-01-01", "2027-01-31", 0, 154), "mois", AUJOURDHUI, "mois-a-venir"],
    ["mois passé, précédent non vide → +10 %", stats("2026-11-01", "2026-11-30", 220, 200), "mois", AUJOURDHUI, "+10 %"],
    ["dernier jour du mois = aujourd’hui → mois-en-cours", stats("2026-12-01", "2026-12-31", 1, 1), "mois", "2026-12-31", "mois-en-cours"],
    ["premier jour du mois = aujourd’hui → mois-en-cours", stats("2026-12-01", "2026-12-31", 1, 1), "mois", "2026-12-01", "mois-en-cours"],
    ["lendemain de fin de mois → variation", stats("2026-12-01", "2026-12-31", 2, 1), "mois", "2027-01-01", "+100 %"],
    ["mois à venir, même sans précédent → mois-a-venir", stats("2027-01-01", "2027-01-31", 0, 0), "mois", AUJOURDHUI, "mois-a-venir"],
    ["semaine 50 (en cours) → +13 %", stats("2026-12-07", "2026-12-12", 69, 61), "semaine", AUJOURDHUI, "+13 %"],
    ["jour 7 (en cours) → +46 %", stats(AUJOURDHUI, AUJOURDHUI, 19, 13), "jour", AUJOURDHUI, "+46 %"],
    ["semaine précédente vide → aucun-precedent", stats("2026-11-23", "2026-11-28", 5, 0), "semaine", AUJOURDHUI, "aucun-precedent"],
    ["jour futur : variation quand même (pas de règle « en cours »)", stats("2026-12-14", "2026-12-14", 10, 20), "jour", AUJOURDHUI, "−50 %"],
    ["même total → stable", stats("2026-12-07", "2026-12-12", 61, 61), "semaine", AUJOURDHUI, "stable"],
  ])("%s", (_, s, periode, aujourdhui, attendu) => {
    expect(enTexte(evolution(s, periode, aujourdhui))).toBe(attendu);
  });

  it("valeur brute de la variation (arrondie seulement à l’affichage)", () => {
    expect(evolution(stats("2026-12-07", "2026-12-12", 69, 61), "semaine", AUJOURDHUI)).toEqual({ etat: "variation", valeur: 69 / 61 - 1 });
  });
});

describe("tauxAnnulation et objectif", () => {
  const parStatut = (Planifie: number, Honore: number, Annule: number, Absent: number) => ({ Planifie, Honore, Annule, Absent });

  it("annulés / total, tous statuts au dénominateur : 9 / 69", () => {
    expect(tauxAnnulation({ total: 69, parStatut: parStatut(55, 3, 9, 2) })).toBeCloseTo(9 / 69);
  });

  it("aucun RDV (total 0) → null", () => {
    expect(tauxAnnulation({ total: 0, parStatut: parStatut(0, 0, 0, 0) })).toBeNull();
  });

  it("aucune annulation → 0", () => {
    expect(tauxAnnulation({ total: 12, parStatut: parStatut(12, 0, 0, 0) })).toBe(0);
  });

  it("objectif : sous 10 %", () => {
    expect(OBJECTIF_TAUX_ANNULATION).toBe(0.1);
  });

  it.each<[number | null, boolean]>([
    [0.13, true],
    [0.1, true],
    [0.0999, false],
    [0.088, false],
    [0, false],
    [null, false],
  ])("taux %s → objectif dépassé : %s", (taux, attendu) => {
    expect(objectifDepasse(taux)).toBe(attendu);
  });
});

describe("regrouperParSemaine", () => {
  const jours = (mois: string, totaux: [string, number][]) => totaux.map(([j, total]) => ({ jour: `${mois}-${j}`, total }));
  const resume = (parJour: { jour: string; total: number }[]) => regrouperParSemaine(parJour).map((s) => [s.numero, s.du, s.au, s.total]);

  it("décembre 2026 (données de démo) : S49 coupée au 1er, S53 coupée au 31", () => {
    const parJour = jours("2026-12", [
      ["01", 8], ["02", 9], ["03", 11], ["04", 13], ["05", 7],
      ["07", 19], ["08", 15], ["09", 10], ["10", 16], ["11", 6], ["12", 3],
      ["14", 10], ["15", 4], ["16", 5], ["17", 9], ["18", 6], ["19", 3],
      ["21", 0], ["22", 0], ["23", 0], ["24", 0], ["25", 0], ["26", 0],
      ["28", 0], ["29", 0], ["30", 0], ["31", 0],
    ]);
    expect(resume(parJour)).toEqual([
      [49, "2026-12-01", "2026-12-05", 48],
      [50, "2026-12-07", "2026-12-12", 69],
      [51, "2026-12-14", "2026-12-19", 37],
      [52, "2026-12-21", "2026-12-26", 0],
      [53, "2026-12-28", "2026-12-31", 0],
    ]);
  });

  it("le lundi de la semaine est gardé, même hors du mois", () => {
    expect(regrouperParSemaine(jours("2026-12", [["01", 8]]))[0].lundi).toBe("2026-11-30");
  });

  it("mois qui commence un samedi (août 2026) : semaine 31 d’un seul jour", () => {
    expect(resume(jours("2026-08", [["01", 4], ["03", 2], ["04", 1]]))).toEqual([
      [31, "2026-08-01", "2026-08-01", 4],
      [32, "2026-08-03", "2026-08-04", 3],
    ]);
  });

  it("mois qui finit un lundi (31 août 2026) : dernière semaine d’un seul jour", () => {
    expect(resume(jours("2026-08", [["28", 1], ["29", 2], ["31", 5]]))).toEqual([
      [35, "2026-08-28", "2026-08-29", 3],
      [36, "2026-08-31", "2026-08-31", 5],
    ]);
  });

  it("janvier 2027 : commence en semaine 53 de 2026, puis semaine 1", () => {
    expect(resume(jours("2027-01", [["01", 2], ["02", 1], ["04", 6]]))).toEqual([
      [53, "2027-01-01", "2027-01-02", 3],
      [1, "2027-01-04", "2027-01-04", 6],
    ]);
  });

  it("aucun jour → aucune semaine", () => {
    expect(regrouperParSemaine([])).toEqual([]);
  });
});

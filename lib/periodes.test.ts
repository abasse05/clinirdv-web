import { describe, expect, it } from "vitest";
import { PERIODE_DEFAUT, decalerPeriode, lirePeriode, plagePeriode, type Periode } from "./periodes";

describe("plagePeriode", () => {
  it.each<[string, Periode, string, { du: string; au: string }]>([
    ["jour : la date elle-même", "jour", "2026-12-07", { du: "2026-12-07", au: "2026-12-07" }],
    ["semaine depuis le lundi", "semaine", "2026-12-07", { du: "2026-12-07", au: "2026-12-12" }],
    ["semaine depuis le samedi", "semaine", "2026-12-12", { du: "2026-12-07", au: "2026-12-12" }],
    ["semaine depuis le dimanche (rattaché à la semaine qui finit la veille)", "semaine", "2026-12-13", { du: "2026-12-07", au: "2026-12-12" }],
    ["semaine à cheval sur deux mois", "semaine", "2026-12-01", { du: "2026-11-30", au: "2026-12-05" }],
    ["semaine à cheval sur deux années", "semaine", "2026-12-30", { du: "2026-12-28", au: "2027-01-02" }],
    ["mois de décembre", "mois", "2026-12-07", { du: "2026-12-01", au: "2026-12-31" }],
    ["mois de février bissextile (2028)", "mois", "2028-02-10", { du: "2028-02-01", au: "2028-02-29" }],
    ["mois de février non bissextile (2027)", "mois", "2027-02-28", { du: "2027-02-01", au: "2027-02-28" }],
    ["mois de 30 jours", "mois", "2026-11-30", { du: "2026-11-01", au: "2026-11-30" }],
  ])("%s", (_, periode, date, attendu) => {
    expect(plagePeriode(periode, date)).toEqual(attendu);
  });
});

describe("decalerPeriode", () => {
  it.each<[string, Periode, string, 1 | -1, string]>([
    ["jour : mardi → lundi", "jour", "2026-12-08", -1, "2026-12-07"],
    ["jour : lundi → samedi (dimanche sauté)", "jour", "2026-12-07", -1, "2026-12-05"],
    ["jour : samedi → lundi (dimanche sauté)", "jour", "2026-12-12", 1, "2026-12-14"],
    ["jour : depuis un dimanche, suivant → lundi", "jour", "2026-12-13", 1, "2026-12-14"],
    ["jour : depuis un dimanche, précédent → samedi", "jour", "2026-12-13", -1, "2026-12-12"],
    ["jour : changement de mois (1er décembre → 30 novembre)", "jour", "2026-12-01", -1, "2026-11-30"],
    ["jour : dimanche 1er novembre sauté et changement de mois", "jour", "2026-11-02", -1, "2026-10-31"],
    ["jour : changement d’année (31 décembre → 1er janvier)", "jour", "2026-12-31", 1, "2027-01-01"],
    ["jour : dimanche 1er janvier sauté et changement d’année", "jour", "2023-01-02", -1, "2022-12-31"],
    ["semaine suivante", "semaine", "2026-12-07", 1, "2026-12-14"],
    ["semaine précédente", "semaine", "2026-12-07", -1, "2026-11-30"],
    ["semaine à cheval sur l’année", "semaine", "2026-12-28", 1, "2027-01-04"],
    ["mois précédent depuis le 31 mars → 1er février", "mois", "2026-03-31", -1, "2026-02-01"],
    ["mois suivant depuis le 31 janvier → 1er février", "mois", "2027-01-31", 1, "2027-02-01"],
    ["mois suivant de décembre → janvier de l’année suivante", "mois", "2026-12-07", 1, "2027-01-01"],
    ["mois précédent de janvier → décembre de l’année précédente", "mois", "2027-01-15", -1, "2026-12-01"],
  ])("%s", (_, periode, date, sens, attendu) => {
    expect(decalerPeriode(periode, date, sens)).toBe(attendu);
  });
});

describe("lirePeriode", () => {
  it.each(["jour", "semaine", "mois"] as const)("« %s » reconnue", (valeur) => {
    expect(lirePeriode(valeur)).toBe(valeur);
  });

  it.each([["annee"], ["Semaine"], [" mois"], [""], [null], [undefined]])("%j → null", (valeur) => {
    expect(lirePeriode(valeur)).toBeNull();
  });

  it("période par défaut : semaine", () => {
    expect(PERIODE_DEFAUT).toBe("semaine");
  });
});

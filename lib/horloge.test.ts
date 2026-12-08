import { describe, expect, it } from "vitest";
import {
  FUSEAU,
  INSTANT_DEMO,
  ajouterJours,
  debutMois,
  debutSemaine,
  ecartJours,
  estJourIso,
  instant,
  jourDeSemaine,
  jourIso,
  numeroSemaine,
  plageMois,
  plageSemaine,
} from "./horloge";

describe("environnement de test", () => {
  it("le fuseau local du processus n’est pas celui d’Abidjan (vitest.config.mts)", () => {
    // Pacific/Kiritimati = UTC+14 : un calcul qui lirait le fuseau local au lieu d’Africa/Abidjan se tromperait de jour.
    expect(new Date("2026-12-07T12:00:00Z").getTimezoneOffset()).toBe(-14 * 60);
    expect(FUSEAU).toBe("Africa/Abidjan");
  });
});

describe("numeroSemaine (ISO 8601)", () => {
  it.each<[string, string, number]>([
    ["2026-12-07", "lundi de la démo", 50],
    ["2026-01-01", "jeudi 1er janvier : semaine 1", 1],
    ["2025-12-29", "lundi 29 décembre 2025 : déjà la semaine 1 de 2026", 1],
    ["2025-12-28", "dimanche 28 décembre 2025 : semaine 52", 52],
    ["2026-12-28", "2026 a 53 semaines (commence un jeudi)", 53],
    ["2027-01-01", "vendredi 1er janvier 2027 : encore la semaine 53 de 2026", 53],
    ["2027-01-03", "dimanche 3 janvier 2027 : fin de la semaine 53", 53],
    ["2027-01-04", "lundi 4 janvier 2027 : semaine 1", 1],
    ["2020-12-31", "2020 a 53 semaines (bissextile commençant un mercredi)", 53],
    ["2021-01-03", "dimanche 3 janvier 2021 : semaine 53 de 2020", 53],
    ["2021-01-04", "lundi 4 janvier 2021 : semaine 1", 1],
  ])("%s (%s) → %i", (jour, _, attendu) => {
    expect(numeroSemaine(jour)).toBe(attendu);
  });
});

describe("jourIso (fuseau d’Abidjan, UTC+0)", () => {
  it.each<[string, string]>([
    ["2026-12-07T09:20:00Z", "2026-12-07"],
    ["2026-12-07T00:00:00Z", "2026-12-07"],
    ["2026-12-07T23:59:59Z", "2026-12-07"],
    ["2026-12-08T00:30:00+01:00", "2026-12-07"],
    ["2026-12-07T23:30:00-05:00", "2026-12-08"],
    ["2026-12-31T23:59:59.999Z", "2026-12-31"],
    ["2027-01-01T00:00:00Z", "2027-01-01"],
  ])("%s → %s", (iso, attendu) => {
    expect(jourIso(new Date(iso))).toBe(attendu);
  });
});

describe("estJourIso", () => {
  it.each(["2026-12-07", "2028-02-29", "2026-01-31"])("%s valide", (jour) => {
    expect(estJourIso(jour)).toBe(true);
  });

  it.each(["2026-02-29", "2026-13-01", "2026-04-31", "2026-12-7", "07-12-2026", "2026-12-07T00:00:00Z", "", "aaaa-mm-jj"])("%j invalide", (jour) => {
    expect(estJourIso(jour)).toBe(false);
  });
});

describe("calculs sur les jours", () => {
  it("ajouterJours : changement de mois, d’année, jour bissextile, recul", () => {
    expect(ajouterJours("2026-12-07", 3)).toBe("2026-12-10");
    expect(ajouterJours("2026-12-31", 1)).toBe("2027-01-01");
    expect(ajouterJours("2028-02-28", 1)).toBe("2028-02-29");
    expect(ajouterJours("2026-03-01", -1)).toBe("2026-02-28");
    expect(ajouterJours("2026-12-07", 0)).toBe("2026-12-07");
  });

  it("ecartJours : nul, positif, négatif, sur l’année", () => {
    expect(ecartJours("2026-12-07", "2026-12-07")).toBe(0);
    expect(ecartJours("2026-12-07", "2026-12-14")).toBe(7);
    expect(ecartJours("2026-12-14", "2026-12-07")).toBe(-7);
    expect(ecartJours("2026-01-01", "2027-01-01")).toBe(365);
  });

  it("jourDeSemaine : 1 = lundi … 7 = dimanche", () => {
    expect(jourDeSemaine("2026-12-07")).toBe(1);
    expect(jourDeSemaine("2026-12-12")).toBe(6);
    expect(jourDeSemaine("2026-12-13")).toBe(7);
  });

  it("debutSemaine : lundi de la semaine, dimanche compris", () => {
    expect(debutSemaine("2026-12-07")).toBe("2026-12-07");
    expect(debutSemaine("2026-12-12")).toBe("2026-12-07");
    expect(debutSemaine("2026-12-13")).toBe("2026-12-07");
    expect(debutSemaine("2027-01-01")).toBe("2026-12-28");
  });

  it("plageSemaine : du lundi au samedi", () => {
    expect(plageSemaine("2026-12-09")).toEqual({ du: "2026-12-07", au: "2026-12-12" });
  });

  it("debutMois : décalage en mois, y compris sur l’année", () => {
    expect(debutMois("2026-12-07")).toBe("2026-12-01");
    expect(debutMois("2026-12-07", -1)).toBe("2026-11-01");
    expect(debutMois("2026-12-07", 1)).toBe("2027-01-01");
    expect(debutMois("2026-01-31", -13)).toBe("2024-12-01");
  });

  it("plageMois : du 1er au dernier jour", () => {
    expect(plageMois("2026-12-07")).toEqual({ du: "2026-12-01", au: "2026-12-31" });
    expect(plageMois("2026-02-15")).toEqual({ du: "2026-02-01", au: "2026-02-28" });
  });
});

describe("instant", () => {
  it("instant figé de la démo : lundi 7 décembre 2026, 09h20", () => {
    expect(instant(INSTANT_DEMO).toISOString()).toBe("2026-12-07T09:20:00.000Z");
  });

  it("sans instant figé : l’heure réelle", () => {
    const avant = Date.now();
    const t = instant(null).getTime();
    expect(t).toBeGreaterThanOrEqual(avant);
    expect(t).toBeLessThanOrEqual(Date.now());
  });
});

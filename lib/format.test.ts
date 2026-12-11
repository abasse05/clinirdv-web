import { describe, expect, it } from "vitest";
import {
  accorder,
  formatJourHeureProche,
  formatJourProche,
  formatAge,
  formatBarreHeure,
  formatBarreJour,
  formatBarreSemaine,
  formatCompte,
  formatDateCourte,
  formatDateLongue,
  formatDateNumerique,
  formatDateSimple,
  formatDateTitre,
  formatDerniereConnexion,
  formatDesactivation,
  formatHeure,
  formatHeureHoraire,
  formatJour,
  formatJourCourt,
  formatJourDate,
  formatJourMois,
  formatMois,
  formatNombre,
  formatPeriode,
  formatPeriodeComparaison,
  formatPlage,
  formatPlageJours,
  formatPourcentage,
  formatRelatif,
  formatVariation,
  initiales,
  motifCourt,
  nomMedecin,
  nomPatient,
  prenomDe,
} from "./format";
import { plagePeriode } from "./periodes";

/* Espace fine insécable (avant « % ») et vrai signe moins, écrits en clair pour les tests. */
const FINE = " ";
const MOINS = "−";
const MAINTENANT = new Date("2026-12-07T09:20:00Z");
const A = "2026-12-07";

describe("dates en français", () => {
  it.each<[string, (v: string) => string, string, string]>([
    ["formatDateLongue", formatDateLongue, A, "lundi 7 décembre 2026"],
    ["formatDateTitre", formatDateTitre, A, "Lundi 7 décembre 2026"],
    ["formatDateSimple", formatDateSimple, "2026-08-12", "12 août 2026"],
    ["formatJourMois", formatJourMois, "2026-12-04", "4 décembre"],
    ["formatJourDate", formatJourDate, "2026-12-14", "lundi 14 décembre"],
    ["formatDateCourte", formatDateCourte, A, "7 déc. 2026"],
    ["formatDateNumerique", formatDateNumerique, "1981-03-14", "14/03/1981"],
    ["formatDateNumerique (1er janvier, zéros)", formatDateNumerique, "2001-01-01", "01/01/2001"],
    ["formatJourCourt", formatJourCourt, A, "lun. 7 déc."],
    ["formatDateLongue depuis un instant à +01:00 (veille à Abidjan)", formatDateLongue, "2026-12-07T00:30:00+01:00", "dimanche 6 décembre 2026"],
  ])("%s", (_, f, valeur, attendu) => {
    expect(f(valeur)).toBe(attendu);
  });

  it("formatMois : mois seul, majuscule initiale (y compris le 1er et le 31)", () => {
    expect(formatMois("2026-12-07")).toBe("Décembre");
    expect(formatMois("2027-01-01")).toBe("Janvier");
    expect(formatMois("2026-08-31")).toBe("Août");
  });

  it("formatJour : abréviation, nom et numéro", () => {
    expect(formatJour(A)).toEqual({ court: "lun.", long: "lundi", numero: "7" });
  });
});

describe("heures", () => {
  it.each<[string, string]>([
    ["2026-12-07T09:30:00Z", "09h30"],
    ["2026-12-07T14:05:00Z", "14h05"],
    ["2026-12-07T00:00:00Z", "00h00"],
    ["2026-12-07T10:30:00+01:00", "09h30"],
  ])("formatHeure(%s) → %s", (iso, attendu) => {
    expect(formatHeure(iso)).toBe(attendu);
  });

  it("formatPlage : tiret demi-cadratin entouré d’espaces", () => {
    expect(formatPlage("2026-12-07T09:30:00Z", "2026-12-07T10:00:00Z")).toBe("09h30 – 10h00");
  });

  it.each<[string, string]>([
    ["2026-12-07T09:30:00Z", "dans 10 min"],
    ["2026-12-07T09:20:00Z", "dans 0 min"],
    ["2026-12-07T09:15:00Z", "il y a 5 min"],
    ["2026-12-07T11:00:00Z", "dans 1 h 40"],
    ["2026-12-07T11:20:00Z", "dans 2 h"],
    ["2026-12-07T11:25:00Z", "dans 2 h 05"],
    ["2026-12-07T08:00:00Z", "il y a 1 h 20"],
  ])("formatRelatif(%s) → %s", (cible, attendu) => {
    expect(formatRelatif(cible, MAINTENANT)).toBe(attendu);
  });
});

describe("formatNombre", () => {
  it("espace fine insécable entre les milliers", () => {
    expect(formatNombre(1248)).toBe(`1${FINE}248`);
    expect(formatNombre(35)).toBe("35");
    expect(formatNombre(0)).toBe("0");
  });
});

describe("formatAge", () => {
  it.each<[string, string]>([
    ["1981-12-07", "45 ans"],
    ["1981-12-08", "44 ans"],
    ["2025-12-07", "1 an"],
    ["2025-12-08", "11 mois"],
    ["2026-04-07", "8 mois"],
    ["2026-11-07", "1 mois"],
    ["2026-11-30", "0 mois"],
    ["2026-12-01", "0 mois"],
  ])("né le %s → %s au 7 décembre 2026", (naissance, attendu) => {
    expect(formatAge(naissance, MAINTENANT)).toBe(attendu);
  });
});

describe("pourcentages et variations", () => {
  it.each<[number, number | undefined, string]>([
    [9 / 69, undefined, `13,0${FINE}%`],
    [6 / 68, undefined, `8,8${FINE}%`],
    [0, undefined, `0,0${FINE}%`],
    [1, undefined, `100,0${FINE}%`],
    [0.1, 0, `10${FINE}%`],
  ])("formatPourcentage(%f, %s)", (valeur, decimales, attendu) => {
    expect(formatPourcentage(valeur, decimales)).toBe(attendu);
  });

  it.each<[number, string]>([
    [0.1, `+10${FINE}%`],
    [0.1311, `+13${FINE}%`],
    [-0.05, `${MOINS}5${FINE}%`],
    [-1, `${MOINS}100${FINE}%`],
    [0.005, `+1${FINE}%`],
    [0, "stable"],
    [0.004, "stable"],
    [-0.004, "stable"],
  ])("formatVariation(%f) → %s", (valeur, attendu) => {
    expect(formatVariation(valeur)).toBe(attendu);
  });

  it("formatVariation : milliers séparés par une espace (caractère laissé à Intl)", () => {
    expect(formatVariation(10.846)).toMatch(/^\+1\s085\u202f%$/u);
  });

  it("formatVariation : vrai signe moins, jamais le trait d’union", () => {
    expect(formatVariation(-0.05)).not.toContain("-");
    expect(formatVariation(-0.05).charCodeAt(0)).toBe(0x2212);
  });
});

describe("accords en nombre", () => {
  it.each<[number, string, string | undefined, string]>([
    [0, "absent", undefined, "absent"],
    [1, "absent", undefined, "absent"],
    [2, "absent", undefined, "absents"],
    [11, "honoré", undefined, "honorés"],
    [2, "RDV annulé", "RDV annulés", "RDV annulés"],
  ])("accorder(%i, %s, %s) → %s", (n, mot, pluriel, attendu) => {
    expect(accorder(n, mot, pluriel)).toBe(attendu);
  });

  it.each<[number, string, string | undefined, string]>([
    [0, "annulé", undefined, "0 annulé"],
    [1, "absent", undefined, "1 absent"],
    [2, "absent", undefined, "2 absents"],
    [1, "autre", undefined, "1 autre"],
    [3, "RDV annulé", "RDV annulés", "3 RDV annulés"],
  ])("formatCompte(%i, %s) → %s", (n, mot, pluriel, attendu) => {
    expect(formatCompte(n, mot, pluriel)).toBe(attendu);
  });
});

describe("motifCourt (motif d’inactivité abrégé)", () => {
  it.each<[string, string]>([
    ["En congé jusqu’au lundi 14 décembre", "en congé"],
    ["En congé jusqu'au 3 janvier", "en congé"],
    ["Arrêt maladie  jusqu’à nouvel ordre", "arrêt maladie"],
    ["Formation à Abidjan", "formation à Abidjan"],
    ["en congé", "en congé"],
  ])("%j → %j", (motif, attendu) => {
    expect(motifCourt(motif)).toBe(attendu);
  });
});

describe("noms", () => {
  it.each<[string, string]>([
    ["Kouassi Aya", "KA"],
    ["Dr N’Guessan Paul", "NP"],
    ["Dr. Bamba Moussa Ibrahim", "BM"],
    ["Kambiré", "K"],
  ])("initiales(%j) → %s", (nom, attendu) => {
    expect(initiales(nom)).toBe(attendu);
  });

  it.each<[string, string]>([
    ["Yapi Adjoua", "Adjoua"],
    ["Dr N’Guessan Paul", "Paul"],
    ["Kouassi Aya Marie", "Aya"],
    ["Kambiré", "Kambiré"],
    ["", ""],
  ])("prenomDe(%j) → %j", (nom, attendu) => {
    expect(prenomDe(nom)).toBe(attendu);
  });

  it("nomPatient et nomMedecin : nom puis prénoms", () => {
    expect(nomPatient({ nom: "Kouassi", prenoms: "Aya" })).toBe("Kouassi Aya");
    expect(nomMedecin({ nom: "Ehui", prenoms: "Clarisse" })).toBe("Dr Ehui Clarisse");
  });
});

describe("périodes (vue d’ensemble Admin)", () => {
  it.each<[string, string, string]>([
    ["semaine long", formatPeriode("semaine", { du: A, au: "2026-12-12" }), "Semaine 50 · du 7 au 12 décembre 2026"],
    ["semaine court", formatPeriode("semaine", { du: A, au: "2026-12-12" }, "court"), "Semaine du 7 au 12 décembre"],
    ["semaine à cheval sur deux mois", formatPeriode("semaine", plagePeriode("semaine", "2026-12-01")), "Semaine 49 · du 30 novembre au 5 décembre 2026"],
    ["semaine à cheval sur deux années", formatPeriode("semaine", plagePeriode("semaine", "2026-12-30")), "Semaine 53 · du 28 décembre 2026 au 2 janvier 2027"],
    ["jour long", formatPeriode("jour", { du: A, au: A }), "Lundi 7 décembre 2026"],
    ["jour court", formatPeriode("jour", { du: A, au: A }, "court"), "Lundi 7 décembre"],
    ["mois", formatPeriode("mois", plagePeriode("mois", A)), "Décembre 2026"],
  ])("formatPeriode %s", (_, obtenu, attendu) => {
    expect(obtenu).toBe(attendu);
  });

  it.each<[string, string, boolean, string]>([
    ["2026-12-01", "2026-12-05", true, "du 1er au 5 décembre 2026"],
    ["2026-12-07", "2026-12-12", false, "du 7 au 12 décembre"],
    ["2026-11-30", "2026-12-05", false, "du 30 novembre au 5 décembre"],
    ["2026-12-28", "2027-01-02", false, "du 28 décembre 2026 au 2 janvier 2027"],
  ])("formatPlageJours(%s, %s, %s)", (du, au, avecAnnee, attendu) => {
    expect(formatPlageJours(du, au, avecAnnee)).toBe(attendu);
  });

  it.each<["jour" | "semaine" | "mois", string, string]>([
    ["semaine", "2026-11-30", "semaine 49"],
    ["jour", "2026-11-30", "lundi 30 novembre"],
    ["mois", "2026-11-01", "novembre 2026"],
  ])("formatPeriodeComparaison(%s, %s) → %s", (periode, du, attendu) => {
    expect(formatPeriodeComparaison(periode, { du })).toBe(attendu);
  });

  it("formatBarreJour", () => {
    expect(formatBarreJour(A)).toEqual({ libelle: "Lun 7", court: "lun", long: "lundi 7 décembre" });
  });

  it("formatBarreHeure", () => {
    expect(formatBarreHeure("08:00")).toEqual({ libelle: "08h", court: "8h", long: "de 08h à 09h" });
    expect(formatBarreHeure("16:00")).toEqual({ libelle: "16h", court: "16h", long: "de 16h à 17h" });
  });

  it("formatBarreSemaine : plage, ou jour unique", () => {
    expect(formatBarreSemaine(49, "2026-12-01", "2026-12-05")).toEqual({ libelle: "S49", long: "semaine 49, du 1er au 5 décembre" });
    expect(formatBarreSemaine(53, "2026-12-31", "2026-12-31")).toEqual({ libelle: "S53", long: "semaine 53, le 31 décembre" });
  });
});

describe("formatJourProche (premier créneau libre)", () => {
  it("aujourd’hui, demain, puis jour en toutes lettres (changement de mois et d’année)", () => {
    expect(formatJourProche("2026-12-07T11:30:00Z", "2026-12-07")).toBe("aujourd’hui");
    expect(formatJourProche("2026-12-08T08:30:00Z", "2026-12-07")).toBe("demain");
    expect(formatJourProche("2026-12-09T08:30:00Z", "2026-12-07")).toBe("mercredi 9 décembre");
    expect(formatJourProche("2027-01-01T08:00:00Z", "2026-12-31")).toBe("demain");
    expect(formatJourProche("2026-12-06T23:59:00Z", "2026-12-07")).toBe("dimanche 6 décembre");
  });

  it("avec l’heure", () => {
    expect(formatJourHeureProche("2026-12-07T11:30:00Z", "2026-12-07")).toBe("aujourd’hui à 11h30");
    expect(formatJourHeureProche("2026-12-15T08:30:00Z", "2026-12-07")).toBe("mardi 15 décembre à 08h30");
  });
});

describe("horaires et comptes", () => {
  it("heure d’horaire courte", () => {
    expect(formatHeureHoraire("08:00")).toBe("08h");
    expect(formatHeureHoraire("14:30")).toBe("14h30");
  });

  it.each<[string | null, string]>([
    ["2026-12-07T08:10:00Z", "aujourd’hui 08h10"],
    ["2026-12-06T23:59:00Z", "hier 23h59"],
    ["2026-12-05T08:15:00Z", "samedi 5 déc."],
    ["2026-12-01T10:00:00Z", "mardi 1 déc."],
    ["2026-11-30T10:00:00Z", "30 nov."],
    ["2025-12-30T10:00:00Z", "30 déc. 2025"],
    [null, "jamais"],
  ])("dernière connexion %s → %s", (instant, attendu) => {
    expect(formatDerniereConnexion(instant, A)).toBe(attendu);
  });

  it("changement d’année : hier tombe le 31 décembre", () => {
    expect(formatDerniereConnexion("2026-12-31T17:40:00Z", "2027-01-01")).toBe("hier 17h40");
    expect(formatDerniereConnexion("2026-12-28T17:40:00Z", "2027-01-01")).toBe("lundi 28 déc.");
  });

  it("désactivation", () => {
    expect(formatDesactivation("2026-12-07T08:47:00Z", A)).toBe("désactivé le 7 déc.");
    expect(formatDesactivation("2025-11-30T17:00:00Z", A)).toBe("désactivé le 30 nov. 2025");
  });
});

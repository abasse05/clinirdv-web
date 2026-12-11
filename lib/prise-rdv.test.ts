import { describe, expect, it } from "vitest";
import {
  ETAPES_REPROGRAMMATION,
  MOTIFS_SUGGERES,
  erreurMotif,
  erreurPrecisions,
  estInstantIso,
  etapeEffective,
  etapePrecedente,
  etapeSuivante,
  lienPriseRdv,
  lienReprogrammation,
  lireDemandeReprogrammation,
  lireDemandeRdv,
  lirePriseRdv,
  premiereEtapeIncomplete,
  retourApresEnregistrement,
  retourAvecPatient,
  retourOuAccueil,
  type Completude,
} from "./prise-rdv";
import { MOTIF_RDV_MAX } from "./types";

const VIDE: Completude = { patient: false, medecin: false, creneau: false, motif: false };
const TOUT: Completude = { patient: true, medecin: true, creneau: true, motif: true };

describe("estInstantIso", () => {
  it.each([
    ["2026-12-08T10:00:00.000Z", true],
    ["2026-12-08T10:00:00Z", true],
    ["2026-12-08T10:00Z", true],
    ["2026-12-08T10:00:00+00:00", false],
    ["2026-12-08 10:00", false],
    ["2026-02-30T10:00:00Z", false],
    ["2026-12-08T25:00:00Z", false],
    ["", false],
  ])("%s → %s", (valeur, attendu) => {
    expect(estInstantIso(valeur)).toBe(attendu);
  });
});

describe("lirePriseRdv, lienPriseRdv", () => {
  it("lit et normalise les paramètres valides", () => {
    expect(
      lirePriseRdv({ patient: "p-519", medecin: "m-np", debut: "2026-12-08T10:00Z", etape: "motif", retour: "/agenda?date=2026-12-08" }),
    ).toEqual({ patient: "p-519", medecin: "m-np", debut: "2026-12-08T10:00:00.000Z", etape: "motif", rdv: null, retour: "/agenda?date=2026-12-08" });
  });

  it("ignore les valeurs invalides, multiples ou les retours externes", () => {
    expect(lirePriseRdv({ patient: "p.519", medecin: ["m-np", "m-km"], debut: "demain", etape: "paiement", rdv: "r 1", retour: "//pirate.example" })).toEqual({
      patient: null,
      medecin: null,
      debut: null,
      etape: null,
      rdv: null,
      retour: null,
    });
  });

  it("aller-retour URL", () => {
    const etat = { patient: "p-519", medecin: "m-np", debut: "2026-12-08T10:00:00.000Z", etape: "creneau" as const, rdv: null, retour: "/patients?patient=p-519" };
    const lien = lienPriseRdv(etat);
    expect(lien).toBe(
      "/rendez-vous/nouveau?patient=p-519&medecin=m-np&debut=2026-12-08T10%3A00%3A00.000Z&etape=creneau&retour=%2Fpatients%3Fpatient%3Dp-519",
    );
    expect(lirePriseRdv(Object.fromEntries(new URL(lien, "http://x").searchParams))).toEqual(etat);
    expect(lienPriseRdv({})).toBe("/rendez-vous/nouveau");
  });

  it("reprogrammation : étape créneau, ou confirmation avec un début", () => {
    expect(lienReprogrammation("r-1", { retour: "/agenda" })).toBe("/rendez-vous/nouveau?rdv=r-1&etape=creneau&retour=%2Fagenda");
    expect(lienReprogrammation("r-1", { debut: "2026-12-08T10:00:00.000Z" })).toBe(
      "/rendez-vous/nouveau?rdv=r-1&debut=2026-12-08T10%3A00%3A00.000Z&etape=confirmation",
    );
  });
});

describe("étapes", () => {
  it("première étape incomplète", () => {
    expect(premiereEtapeIncomplete(VIDE)).toBe("patient");
    expect(premiereEtapeIncomplete({ ...VIDE, patient: true, creneau: true })).toBe("medecin");
    expect(premiereEtapeIncomplete(TOUT)).toBe("confirmation");
    expect(premiereEtapeIncomplete({ ...VIDE, creneau: true }, ETAPES_REPROGRAMMATION)).toBe("confirmation");
    expect(premiereEtapeIncomplete(VIDE, ETAPES_REPROGRAMMATION)).toBe("creneau");
  });

  it("étape effective : jamais au-delà de la première incomplète", () => {
    expect(etapeEffective(null, VIDE)).toBe("patient");
    expect(etapeEffective("confirmation", VIDE)).toBe("patient");
    expect(etapeEffective("confirmation", { ...TOUT, motif: false })).toBe("motif"); // rechargement : motif perdu
    expect(etapeEffective("patient", TOUT)).toBe("patient"); // retour en arrière permis
    expect(etapeEffective("creneau", { ...VIDE, patient: true, medecin: true })).toBe("creneau");
    expect(etapeEffective(null, { ...VIDE, patient: true, medecin: true, creneau: true })).toBe("motif");
    expect(etapeEffective("patient", VIDE, ETAPES_REPROGRAMMATION)).toBe("creneau"); // hors parcours
  });

  it("suivante : saute les étapes déjà remplies (pré-remplissage depuis l'agenda)", () => {
    const depuisAgenda = { ...VIDE, patient: true, medecin: true, creneau: true };
    expect(etapeSuivante("patient", depuisAgenda)).toBe("motif");
    expect(etapeSuivante("patient", { ...VIDE, patient: true })).toBe("medecin");
    expect(etapeSuivante("motif", TOUT)).toBe("confirmation");
    expect(etapeSuivante("creneau", { ...VIDE, creneau: true }, ETAPES_REPROGRAMMATION)).toBe("confirmation");
  });

  it("précédente", () => {
    expect(etapePrecedente("patient")).toBeNull();
    expect(etapePrecedente("motif")).toBe("creneau");
    expect(etapePrecedente("creneau", ETAPES_REPROGRAMMATION)).toBeNull();
    expect(etapePrecedente("confirmation", ETAPES_REPROGRAMMATION)).toBe("creneau");
  });
});

describe("motif et précisions", () => {
  it("motif obligatoire, 120 caractères au plus après nettoyage", () => {
    expect(erreurMotif("")).toMatch(/motif/);
    expect(erreurMotif("   ")).toMatch(/motif/);
    expect(erreurMotif("a".repeat(MOTIF_RDV_MAX))).toBeNull();
    expect(erreurMotif(` ${"a".repeat(MOTIF_RDV_MAX)}  `)).toBeNull();
    expect(erreurMotif("a".repeat(MOTIF_RDV_MAX + 1))).toMatch(/120/);
    for (const m of MOTIFS_SUGGERES) expect(erreurMotif(m)).toBeNull();
  });

  it("précisions facultatives, 250 au plus", () => {
    expect(erreurPrecisions("")).toBeNull();
    expect(erreurPrecisions("a".repeat(250))).toBeNull();
    expect(erreurPrecisions("a".repeat(251))).toMatch(/250/);
  });
});

describe("lireDemandeRdv", () => {
  const valide = { patientId: "p-519", medecinId: "m-np", debut: "2026-12-08T10:00:00Z", motif: "  Suivi   tension ", precisions: "  ", rappelSms: true };

  it("demande valide, nettoyée", () => {
    expect(lireDemandeRdv(valide)).toEqual({
      ok: true,
      valeur: { patientId: "p-519", medecinId: "m-np", debut: "2026-12-08T10:00:00.000Z", motif: "Suivi tension", precisions: null, rappelSms: true },
    });
    expect(lireDemandeRdv({ ...valide, rappelSms: undefined, precisions: undefined })).toMatchObject({ ok: true, valeur: { rappelSms: false, precisions: null } });
  });

  it("messages par champ", () => {
    const r = lireDemandeRdv({ patientId: "p 1", medecinId: 4, debut: "2026-12-08T10:00:00+01:00", motif: "", precisions: 3, rappelSms: "oui" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.erreurs).sort()).toEqual(["debut", "medecinId", "motif", "patientId", "precisions", "rappelSms"]);
    expect(lireDemandeRdv({ ...valide, motif: "a".repeat(121) })).toMatchObject({ ok: false, erreurs: { motif: expect.stringMatching(/120/) } });
    expect(lireDemandeRdv({ ...valide, precisions: "a".repeat(251) })).toMatchObject({ ok: false, erreurs: { precisions: expect.stringMatching(/250/) } });
  });
});

describe("lireDemandeReprogrammation", () => {
  it("début obligatoire en instant ISO UTC", () => {
    expect(lireDemandeReprogrammation({ debut: "2026-12-08T10:00Z" })).toEqual({ ok: true, valeur: { debut: "2026-12-08T10:00:00.000Z" } });
    expect(lireDemandeReprogrammation({})).toMatchObject({ ok: false });
    expect(lireDemandeReprogrammation({ debut: 12 })).toMatchObject({ ok: false });
  });
});

describe("retours", () => {
  const rdv = { id: "r-9", debut: "2026-12-08T10:00:00.000Z", medecin: { id: "m-np" } };

  it("par défaut : tableau de bord", () => {
    expect(retourOuAccueil(null)).toBe("/");
    expect(retourApresEnregistrement(null, rdv)).toBe("/");
  });

  it("fiche patient : inchangée", () => {
    expect(retourApresEnregistrement("/patients?patient=p-519", rdv)).toBe("/patients?patient=p-519");
  });

  it("agenda : jour du RDV, détail ouvert, filtre d'un autre médecin retiré", () => {
    expect(retourApresEnregistrement("/agenda?date=2026-12-07&vue=semaine&medecin=m-np", rdv)).toBe("/agenda?date=2026-12-08&vue=semaine&medecin=m-np&rdv=r-9");
    expect(retourApresEnregistrement("/agenda?date=2026-12-07&vue=jour&medecin=m-km", rdv)).toBe("/agenda?date=2026-12-08&vue=jour&rdv=r-9");
    expect(retourApresEnregistrement("/agenda", rdv)).toBe("/agenda?date=2026-12-08&rdv=r-9&vue=jour");
  });

  it("création d'un patient depuis l'assistant", () => {
    expect(retourAvecPatient("/rendez-vous/nouveau?medecin=m-np&etape=patient&retour=%2Fagenda", "p-713")).toBe(
      "/rendez-vous/nouveau?medecin=m-np&retour=%2Fagenda&patient=p-713",
    );
    expect(retourAvecPatient("/patients", "p-713")).toBeNull();
    expect(retourAvecPatient(null, "p-713")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { MOT_DE_PASSE_MAX, erreurMotDePasse, reglesMotDePasse } from "./mot-de-passe";

describe("reglesMotDePasse", () => {
  it("cases cochées en direct ; « différent du temporaire » inconnu dans le navigateur", () => {
    expect(reglesMotDePasse("Palmiers2026")).toEqual({ longueur: true, majuscule: true, chiffre: true, different: null });
    expect(reglesMotDePasse("palmiers")).toEqual({ longueur: false, majuscule: false, chiffre: false, different: null });
  });

  it("borne exacte : 9 caractères refusés, 10 acceptés", () => {
    expect(reglesMotDePasse("Abcdefgh1").longueur).toBe(false);
    expect(reglesMotDePasse("Abcdefgh12").longueur).toBe(true);
  });

  it("majuscule accentuée et chiffres comptés comme tels", () => {
    expect(reglesMotDePasse("école").majuscule).toBe(false);
    expect(reglesMotDePasse("École").majuscule).toBe(true);
  });
});

describe("erreurMotDePasse", () => {
  it.each<[string, string, string | null]>([
    ["vide", "", "Choisissez un mot de passe."],
    ["trop court", "Abc123", "Le mot de passe doit contenir au moins 10 caractères."],
    ["sans majuscule", "palmiers2026", "Le mot de passe doit contenir au moins une majuscule."],
    ["sans chiffre", "PalmiersCocody", "Le mot de passe doit contenir au moins un chiffre."],
    ["valide", "Palmiers2026", null],
  ])("%s", (_, nouveau, attendu) => {
    expect(erreurMotDePasse(nouveau)).toBe(attendu);
  });

  it("identique au temporaire : refusé, après les autres règles", () => {
    expect(erreurMotDePasse("Baobab-4827", { egalAuTemporaire: true })).toBe("Choisissez un mot de passe différent du mot de passe temporaire.");
    expect(erreurMotDePasse("court", { egalAuTemporaire: true })).toBe("Le mot de passe doit contenir au moins 10 caractères.");
  });

  it("trop long", () => {
    expect(erreurMotDePasse(`A1${"a".repeat(MOT_DE_PASSE_MAX)}`)).toBe("256 caractères au plus.");
  });
});

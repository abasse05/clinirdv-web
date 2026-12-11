import { describe, expect, it } from "vitest";
import { MESSAGE_ACTUEL_REQUIS, MOT_DE_PASSE_MAX, erreurMotDePasse, erreurMotDePasseActuel, reglesMotDePasse } from "./mot-de-passe";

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

describe("changement volontaire (écran Compte)", () => {
  it("« différent de l’actuel » vérifié en direct quand les deux champs sont remplis", () => {
    expect(reglesMotDePasse("Palmiers2027", { actuel: "Palmiers2026!" }).different).toBe(true);
    expect(reglesMotDePasse("Palmiers2026!", { actuel: "Palmiers2026!" }).different).toBe(false);
  });

  it("inconnu tant qu’un des deux champs est vide", () => {
    expect(reglesMotDePasse("", { actuel: "Palmiers2026!" }).different).toBeNull();
    expect(reglesMotDePasse("Palmiers2027", { actuel: "" }).different).toBeNull();
  });

  it("comparaison exacte : la casse compte", () => {
    expect(reglesMotDePasse("palmiers2026!", { actuel: "Palmiers2026!" }).different).toBe(true);
  });

  it("identique à l’actuel : refusé, après les autres règles", () => {
    expect(erreurMotDePasse("Palmiers2026!", { egalAActuel: true })).toBe("Choisissez un mot de passe différent de l’actuel.");
    expect(erreurMotDePasse("court", { egalAActuel: true })).toBe("Le mot de passe doit contenir au moins 10 caractères.");
  });

  it("mot de passe actuel : obligatoire, 256 caractères au plus", () => {
    expect(erreurMotDePasseActuel("")).toBe(MESSAGE_ACTUEL_REQUIS);
    expect(erreurMotDePasseActuel("x".repeat(MOT_DE_PASSE_MAX))).toBeNull();
    expect(erreurMotDePasseActuel("x".repeat(MOT_DE_PASSE_MAX + 1))).toBe("256 caractères au plus.");
  });
});

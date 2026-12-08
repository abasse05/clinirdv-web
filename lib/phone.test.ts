import { describe, expect, it } from "vitest";
import { digitsOnly, formatInternational, formatLocal, isValidPhone, phoneError, toE164 } from "./phone";

const OBLIGATOIRE = "Le numéro de téléphone est obligatoire.";
const LONGUEUR = "Le numéro doit avoir 10 chiffres, par exemple 07 08 12 34 56.";
const PREFIXE = "Le numéro doit commencer par 01, 05, 07, 21, 25 ou 27.";

describe("préfixes", () => {
  it.each(["01", "05", "07", "21", "25", "27"])("préfixe %s accepté", (prefixe) => {
    const numero = `${prefixe}08123456`;
    expect(phoneError(numero)).toBeNull();
    expect(isValidPhone(numero)).toBe(true);
  });

  it.each(["00", "02", "03", "04", "06", "08", "09", "10", "20", "22", "26", "28", "77"])("préfixe %s refusé", (prefixe) => {
    expect(phoneError(`${prefixe}08123456`)).toBe(PREFIXE);
    expect(isValidPhone(`${prefixe}08123456`)).toBe(false);
  });
});

describe("longueur et saisie", () => {
  it.each<[string, string, string | null]>([
    ["vide", "", OBLIGATOIRE],
    ["espaces seuls", "   ", OBLIGATOIRE],
    ["lettres seules", "abc", OBLIGATOIRE],
    ["9 chiffres", "070812345", LONGUEUR],
    ["ancien format à 8 chiffres", "08123456", LONGUEUR],
    ["10 chiffres collés", "0708123456", null],
    ["par paires avec espaces", "07 08 12 34 56", null],
    ["avec points", "07.08.12.34.56", null],
    ["avec tirets", "07-08-12-34-56", null],
    ["indicatif +225", "+225 07 08 12 34 56", null],
    ["indicatif 225 sans +", "2250708123456", null],
    ["préfixe invalide avec indicatif", "+225 08 08 12 34 56", PREFIXE],
  ])("%s (%j)", (_, saisie, attendu) => {
    expect(phoneError(saisie)).toBe(attendu);
  });

  it("au-delà de 10 chiffres, la saisie est tronquée à 10 (comportement actuel du champ)", () => {
    expect(digitsOnly("07081234569")).toBe("0708123456");
    expect(isValidPhone("07081234569")).toBe(true);
  });

  it("indicatif retiré seulement s’il précède un numéro complet", () => {
    expect(digitsOnly("+225 07 08 12 34 56")).toBe("0708123456");
    expect(digitsOnly("2250708")).toBe("2250708");
  });
});

describe("conversions", () => {
  it.each<[string, string]>([
    ["07 08 12 34 56", "+2250708123456"],
    ["+225 0708123456", "+2250708123456"],
    ["27.22.44.55.66", "+2252722445566"],
  ])("toE164(%j) → %s", (saisie, attendu) => {
    expect(toE164(saisie)).toBe(attendu);
  });

  it.each<[string, string]>([
    ["0708123456", "07 08 12 34 56"],
    ["+2250708123456", "07 08 12 34 56"],
    ["07081", "07 08 1"],
    ["", ""],
  ])("formatLocal(%j) → %j", (saisie, attendu) => {
    expect(formatLocal(saisie)).toBe(attendu);
  });

  it("formatInternational : indicatif puis paires", () => {
    expect(formatInternational("+2250708123456")).toBe("+225 07 08 12 34 56");
  });

  it("aller-retour : E.164 → affichage → E.164", () => {
    const e164 = toE164("05 44 33 22 11");
    expect(toE164(formatInternational(e164))).toBe(e164);
  });
});

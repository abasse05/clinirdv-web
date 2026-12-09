import { describe, expect, it } from "vitest";
import { digitsOnly, estTelephoneAffiche, formatInternational, formatLocal, isValidPhone, phoneError, toE164 } from "./phone";

const OBLIGATOIRE = "Le numéro de téléphone est obligatoire.";
const LONGUEUR = "Le numéro doit avoir 10 chiffres, par exemple 07\u00a008\u00a012\u00a034\u00a056.";
const PREFIXE = "Le numéro doit commencer par 01, 05, 07, 21, 25 ou 27.";
const TROP_LONG = "Le numéro doit comporter 10 chiffres.";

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
    ["11 chiffres", "07081234569", TROP_LONG],
    ["11 chiffres par paires", "07 08 12 34 56 9", TROP_LONG],
    ["indicatif +225 puis 11 chiffres", "+225 07 08 12 34 56 9", TROP_LONG],
    ["12 chiffres commençant par 225 (indicatif incomplet)", "225070812345", TROP_LONG],
    ["11 chiffres commençant par 225", "22507081234", TROP_LONG],
  ])("%s (%j)", (_, saisie, attendu) => {
    expect(phoneError(saisie)).toBe(attendu);
  });

  it("au-delà de 10 chiffres, rien n’est tronqué : la saisie est refusée", () => {
    expect(digitsOnly("07081234569")).toBe("07081234569");
    expect(isValidPhone("07081234569")).toBe(false);
    expect(formatLocal("07081234569")).toBe("07 08 12 34 56 9");
  });

  it("indicatif 225 retiré seulement s’il est suivi d’au moins 10 chiffres", () => {
    expect(digitsOnly("+225 07 08 12 34 56")).toBe("0708123456");
    expect(digitsOnly("+225 07 08 12 34 56 9")).toBe("07081234569");
    expect(digitsOnly("225070812345")).toBe("225070812345");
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

describe("estTelephoneAffiche (numéro à garder sur une ligne)", () => {
  it.each([
    ["+225 07 08 12 34 56", true],
    ["07 08 12 34 56", true],
    [" +225 27 22 44 51 70 ", true],
    ["+225 07 08 12 34 5", false],
    ["+225 07 08 12 34 56 9", false],
    ["+2250708123456", false],
    ["Cocody Angré, 8ᵉ tranche, Abidjan", false],
    ["14/03/1981", false],
    ["", false],
  ])("%j → %s", (texte, attendu) => {
    expect(estTelephoneAffiche(texte)).toBe(attendu);
  });

  it("le numéro d’exemple du message d’erreur est insécable", () => {
    expect(phoneError("0708")).toMatch(/07\u00a008\u00a012\u00a034\u00a056/);
  });

  it("reconnaît tout numéro produit par formatInternational et formatLocal", () => {
    expect(estTelephoneAffiche(formatInternational("+2250505318742"))).toBe(true);
    expect(estTelephoneAffiche(formatLocal("0505318742"))).toBe(true);
  });
});

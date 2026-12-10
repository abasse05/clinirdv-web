import { describe, expect, it } from "vitest";
import {
  ADRESSE_MAX,
  NOM_MAX,
  champsModifies,
  comparerPatients,
  correspondRecherche,
  dateSaisie,
  detecterDoublons,
  diffPatient,
  doitControlerDoublons,
  doublonsConfirmes,
  fusionnerSurConflit,
  lireDateSaisie,
  lireDoublonsConfirmes,
  libelleAuditPatient,
  lienModifierPatient,
  lienPatients,
  masqueDateSaisie,
  normaliserNom,
  reperesRdv,
  validerModification,
  validerPatient,
} from "./patients";
import type { DonneesPatient, Patient, RendezVous } from "./types";

const MAINTENANT = new Date("2026-12-07T09:20:00Z");

const patient = (id: string, champs: Partial<Patient> = {}): Patient => ({
  id,
  numeroDossier: `P-${id.slice(2).padStart(5, "0")}`,
  nom: "Kouassi",
  prenoms: "Aya",
  sexe: "Femme",
  dateNaissance: "1981-03-14",
  telephone: "+2250708123456",
  adresse: null,
  creeLe: "2023-02-10T10:12:00Z",
  version: "v1",
  ...champs,
});

const saisie = (champs: Record<string, unknown> = {}) => ({
  nom: "Kouassi",
  prenoms: "Aya",
  sexe: "Femme",
  dateNaissance: "1981-03-14",
  telephone: "07 08 12 34 56",
  adresse: "Cocody Angré",
  ...champs,
});

describe("normaliserNom", () => {
  it.each<[string, string]>([
    ["N’Guessan", "nguessan"],
    ["N'Guessan", "nguessan"],
    ["  Jean-Marc  ", "jean marc"],
    ["Mariétou", "marietou"],
    ["KOUASSI   Aya", "kouassi aya"],
    ["Bénédicte", "benedicte"],
  ])("%s → %s", (entree, attendu) => {
    expect(normaliserNom(entree)).toBe(attendu);
  });
});

describe("date de naissance", () => {
  it.each<[string, string]>([
    ["14031981", "14/03/1981"],
    ["140", "14/0"],
    ["14/", "14"],
    ["1403", "14/03"],
    ["14/03/19815", "14/03/1981"],
    ["ab12", "12"],
  ])("masqueDateSaisie(%s) → %s", (entree, attendu) => {
    expect(masqueDateSaisie(entree)).toBe(attendu);
  });

  it.each<[string, string]>([
    ["14/03/1981", "1981-03-14"],
    ["4/3/1981", "1981-03-04"],
    ["14-03-1981", "1981-03-14"],
    ["29/02/2024", "2024-02-29"],
    ["07/12/2026", "2026-12-07"], // aujourd'hui : accepté (nouveau-né)
    ["08/12/1906", "1906-12-08"], // 119 ans révolus
  ])("lireDateSaisie(%s) → %s", (entree, iso) => {
    expect(lireDateSaisie(entree, MAINTENANT)).toEqual({ ok: true, iso });
  });

  it.each<[string, RegExp]>([
    ["", /obligatoire/],
    ["31/02/1990", /Date invalide/],
    ["29/02/2023", /Date invalide/],
    ["14/13/1990", /Date invalide/],
    ["1981-03-14", /Date invalide/],
    ["14/03/81", /Date invalide/],
    ["08/12/2026", /futur/], // demain
    ["01/01/2027", /futur/], // changement d'année
    ["07/12/1905", /120 ans/], // 121 ans révolus aujourd'hui
  ])("lireDateSaisie(%s) refusée", (entree, message) => {
    const resultat = lireDateSaisie(entree, MAINTENANT);
    expect(resultat.ok).toBe(false);
    if (!resultat.ok) expect(resultat.erreur).toMatch(message);
  });

  it("borne : 120 ans révolus aujourd'hui, ou 120 ans la veille de ses 121 ans, encore acceptés", () => {
    expect(lireDateSaisie("07/12/1906", MAINTENANT)).toEqual({ ok: true, iso: "1906-12-07" });
    expect(lireDateSaisie("08/12/1905", MAINTENANT)).toEqual({ ok: true, iso: "1905-12-08" });
  });

  it("dateSaisie : ISO → jj/mm/aaaa, vide si invalide", () => {
    expect(dateSaisie("1981-03-14")).toBe("14/03/1981");
    expect(dateSaisie("1981-02-30")).toBe("");
  });
});

describe("validerPatient", () => {
  it("normalise : espaces, téléphone en E.164, adresse vide → null", () => {
    const r = validerPatient(saisie({ nom: "  Kouassi ", prenoms: "Aya   Marie", adresse: "   " }), MAINTENANT);
    expect(r).toEqual({
      ok: true,
      donnees: { nom: "Kouassi", prenoms: "Aya Marie", sexe: "Femme", dateNaissance: "1981-03-14", telephone: "+2250708123456", adresse: null },
    });
  });

  it("accepte un téléphone déjà en E.164 et une adresse absente", () => {
    const r = validerPatient(saisie({ telephone: "+2250708123456", adresse: undefined }), MAINTENANT);
    expect(r.ok && r.donnees.telephone).toBe("+2250708123456");
    expect(r.ok && r.donnees.adresse).toBeNull();
  });

  it.each<[string, string]>([
    ["11 chiffres", "07 08 12 34 567"],
    ["+225 et 11 chiffres", "+225 07 08 12 34 567"],
    ["12 chiffres collés", "070812345678"],
  ])("téléphone de plus de 10 chiffres refusé (%s)", (_, telephone) => {
    const r = validerPatient(saisie({ telephone }), MAINTENANT);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreurs.telephone).toBe("Le numéro doit comporter 10 chiffres.");
  });

  it.each<[string, Record<string, unknown>, string]>([
    ["nom vide", { nom: "  " }, "nom"],
    ["nom trop long", { nom: "A".repeat(NOM_MAX + 1) }, "nom"],
    ["nom avec chiffres", { nom: "Kouassi2" }, "nom"],
    ["prénoms absents", { prenoms: undefined }, "prenoms"],
    ["sexe inconnu", { sexe: "Autre" }, "sexe"],
    ["sexe absent", { sexe: null }, "sexe"],
    ["date au format jj/mm/aaaa (l'API attend l'ISO)", { dateNaissance: "14/03/1981" }, "dateNaissance"],
    ["date future", { dateNaissance: "2026-12-08" }, "dateNaissance"],
    ["téléphone trop court", { telephone: "07 58 41" }, "telephone"],
    ["préfixe inconnu", { telephone: "09 08 12 34 56" }, "telephone"],
    ["adresse trop longue", { adresse: "a".repeat(ADRESSE_MAX + 1) }, "adresse"],
    ["adresse non texte", { adresse: 12 }, "adresse"],
  ])("%s → erreur sur %s", (_, champs, champ) => {
    const r = validerPatient(saisie(champs), MAINTENANT);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.erreurs)).toEqual([champ]);
  });

  it("noms composés acceptés : apostrophe, trait d'union, accents", () => {
    expect(validerPatient(saisie({ nom: "N’Guessan", prenoms: "Jean-Marie Célestin" }), MAINTENANT).ok).toBe(true);
  });

  it("toutes les erreurs à la fois", () => {
    const r = validerPatient({}, MAINTENANT);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.erreurs).sort()).toEqual(["dateNaissance", "nom", "prenoms", "sexe", "telephone"]);
  });
});

describe("validerModification (PATCH)", () => {
  it("seulement les champs présents, normalisés", () => {
    expect(validerModification({ telephone: "05 05 05 05 05", adresse: "" }, MAINTENANT)).toEqual({
      ok: true,
      patch: { telephone: "+2250505050505", adresse: null },
    });
  });

  it("un champ présent mais vide est une erreur (nom obligatoire)", () => {
    expect(validerModification({ nom: "" }, MAINTENANT)).toEqual({ ok: false, erreurs: { nom: "Le nom est obligatoire." } });
  });

  it("aucun champ : patch vide ; champs inconnus ignorés", () => {
    expect(validerModification({ inconnu: "x" } as Record<string, unknown>, MAINTENANT)).toEqual({ ok: true, patch: {} });
  });

  it("téléphone de 11 chiffres refusé", () => {
    const r = validerModification({ telephone: "07 08 12 34 567" }, MAINTENANT);
    expect(r).toEqual({ ok: false, erreurs: { telephone: "Le numéro doit comporter 10 chiffres." } });
  });
});

describe("correspondRecherche", () => {
  const aya = patient("p-412");
  const ng = patient("p-711", { nom: "N’Guessan", prenoms: "Kouassi Affoué Marie-Laure", telephone: "+2250709456123" });

  it.each<[string, Patient, string, boolean]>([
    ["vide", aya, "  ", true],
    ["début du nom", aya, "Kou", true],
    ["sans accent ni majuscule", ng, "affoue", true],
    ["apostrophe omise", ng, "nguess", true],
    ["apostrophe droite", ng, "n'gue", true],
    ["trait d'union : second prénom", ng, "laure", true],
    ["ordre inversé", aya, "aya kou", true],
    ["milieu d'un mot : non", aya, "uass", false],
    ["un mot ne correspond pas", aya, "aya traore", false],
    ["chiffres du numéro", aya, "07 08 12", true],
    ["fin du numéro", aya, "3456", true],
    ["numéro complet avec indicatif", aya, "+225 07 08 12 34 56", true],
    ["indicatif collé", aya, "2250708123456", true],
    ["autre numéro", aya, "07 99 00", false],
    ["« 225 » seul cherché dans le numéro local", aya, "225", false],
  ])("%s", (_, p, q, attendu) => {
    expect(correspondRecherche(p, q)).toBe(attendu);
  });
});

describe("comparerPatients", () => {
  it("nom, puis prénoms, sans tenir compte des accents", () => {
    const liste = [patient("p-2", { nom: "Éhui" }), patient("p-1", { nom: "Bamba", prenoms: "Koffi" }), patient("p-3", { nom: "Bamba", prenoms: "Fatou" })];
    expect(liste.sort(comparerPatients).map((p) => p.id)).toEqual(["p-3", "p-1", "p-2"]);
  });
});

describe("reperesRdv", () => {
  const r = (id: string, debut: string, statut: RendezVous["statut"]) => ({ id, debut, statut });

  it("dernier passé hors annulés, prochain planifié à venir", () => {
    const rdvs = [
      r("a", "2026-11-09T09:00:00Z", "Honore"),
      r("b", "2026-12-07T08:00:00Z", "Annule"),
      r("c", "2026-12-07T08:30:00Z", "Absent"),
      r("d", "2026-12-14T10:00:00Z", "Planifie"),
      r("e", "2026-12-08T10:00:00Z", "Planifie"),
      r("f", "2026-12-09T10:00:00Z", "Annule"),
    ];
    expect(reperesRdv(rdvs, MAINTENANT)).toEqual({
      dernierRdv: { rendezVousId: "c", debut: "2026-12-07T08:30:00Z", statut: "Absent" },
      prochainRdv: { rendezVousId: "e", debut: "2026-12-08T10:00:00Z", statut: "Planifie" },
    });
  });

  it("borne : un RDV qui commence maintenant est « prochain », pas « dernier »", () => {
    const rdvs = [r("x", MAINTENANT.toISOString(), "Planifie")];
    expect(reperesRdv(rdvs, MAINTENANT)).toEqual({
      dernierRdv: null,
      prochainRdv: { rendezVousId: "x", debut: MAINTENANT.toISOString(), statut: "Planifie" },
    });
  });

  it("aucun RDV", () => {
    expect(reperesRdv([], MAINTENANT)).toEqual({ dernierRdv: null, prochainRdv: null });
  });
});

describe("doublons possibles", () => {
  const existants = [
    patient("p-412"),
    patient("p-500", { nom: "Traoré", prenoms: "Ibrahim", dateNaissance: "1990-01-01", telephone: "+2250747901123" }),
    patient("p-600", { nom: "KOUASSI", prenoms: "aya", dateNaissance: "1981-03-14", telephone: "+2250101010101" }),
    patient("p-700", { nom: "Kouassi", prenoms: "Aya", dateNaissance: "1981-03-15", telephone: "+2250505050505" }),
  ];

  it("téléphone et identité (sans accent ni majuscule) ; date différente : non", () => {
    const d = detecterDoublons({ nom: "Kouassi", prenoms: "Aya", dateNaissance: "1981-03-14", telephone: "+2250708123456" }, existants);
    expect(d.map((x) => [x.id, x.motifs])).toEqual([
      ["p-412", ["telephone", "identite"]],
      ["p-600", ["identite"]],
    ]);
  });

  it("téléphone seul, saisi sous une autre forme", () => {
    const d = detecterDoublons({ nom: "Yao", prenoms: "Paul", dateNaissance: "2000-01-01", telephone: "07 47 90 11 23" }, existants);
    expect(d.map((x) => [x.id, x.motifs])).toEqual([["p-500", ["telephone"]]]);
  });

  it("même nom de famille et même date, prénoms différents : pas un doublon", () => {
    expect(detecterDoublons({ nom: "Kouassi", prenoms: "Awa", dateNaissance: "1981-03-14", telephone: "+2252722445170" }, existants)).toEqual([]);
  });

  it("le patient modifié est exclu", () => {
    const d = detecterDoublons({ nom: "Kouassi", prenoms: "Aya", dateNaissance: "1981-03-14", telephone: "+2250708123456" }, existants, "p-412");
    expect(d.map((x) => x.id)).toEqual(["p-600"]);
  });

  it("renvoie l'identité du doublon, sans adresse ni version", () => {
    const [d] = detecterDoublons({ nom: "X", prenoms: "Y", dateNaissance: "2000-01-01", telephone: "+2250747901123" }, existants);
    expect(Object.keys(d).sort()).toEqual(["dateNaissance", "id", "motifs", "nom", "numeroDossier", "prenoms", "sexe", "telephone"]);
  });

  it.each<[string, Partial<Patient>, boolean]>([
    ["rien ne change", {}, false],
    ["majuscules seules", { nom: "KOUASSI" }, false],
    ["adresse seule", { adresse: "Bingerville" }, false],
    ["téléphone", { telephone: "+2250505050505" }, true],
    ["prénoms", { prenoms: "Awa" }, true],
    ["date de naissance", { dateNaissance: "1981-03-15" }, true],
  ])("doitControlerDoublons : %s → %s", (_, champs, attendu) => {
    expect(doitControlerDoublons(patient("p-412"), patient("p-412", champs))).toBe(attendu);
  });

  it("doublonsConfirmes : tous les détectés doivent être confirmés", () => {
    expect(doublonsConfirmes([{ id: "p-1" }, { id: "p-2" }], ["p-2", "p-1"])).toBe(true);
    expect(doublonsConfirmes([{ id: "p-1" }, { id: "p-3" }], ["p-1"])).toBe(false);
    expect(doublonsConfirmes([], [])).toBe(true);
  });

  it.each<[unknown, string[] | null]>([
    [undefined, []],
    [null, []],
    [["p-1", "p-2"], ["p-1", "p-2"]],
    ["p-1", null],
    [[1], null],
    [["p 1"], null],
    [Array.from({ length: 21 }, (_, i) => `p-${i}`), null],
  ])("lireDoublonsConfirmes(%j) → %j", (valeur, attendu) => {
    expect(lireDoublonsConfirmes(valeur)).toEqual(attendu);
  });
});

describe("différences", () => {
  const avant: DonneesPatient = {
    nom: "Kouassi",
    prenoms: "Aya",
    sexe: "Femme",
    dateNaissance: "1981-03-14",
    telephone: "+2250708123465",
    adresse: "Cocody Riviera 2, Abidjan",
  };
  const apres: DonneesPatient = { ...avant, telephone: "+2250708123456", adresse: "Cocody Angré, 8ᵉ tranche, Abidjan" };

  it("diffPatient : valeurs affichées, ordre du formulaire, champs inchangés", () => {
    expect(diffPatient(avant, apres)).toEqual({
      changements: [
        { champ: "telephone", libelle: "Téléphone", avant: "+225 07 08 12 34 65", apres: "+225 07 08 12 34 56" },
        { champ: "adresse", libelle: "Adresse", avant: "Cocody Riviera 2, Abidjan", apres: "Cocody Angré, 8ᵉ tranche, Abidjan" },
      ],
      inchanges: [
        { libelle: "Nom", valeur: "Kouassi" },
        { libelle: "Prénoms", valeur: "Aya" },
        { libelle: "Sexe", valeur: "Femme" },
        { libelle: "Date de naissance", valeur: "14/03/1981" },
      ],
    });
  });

  it("diffPatient à la création : champs renseignés depuis null, adresse vide omise", () => {
    const { changements, inchanges } = diffPatient(null, { ...avant, adresse: null });
    expect(changements.map((c) => [c.champ, c.avant, c.apres])).toEqual([
      ["nom", null, "Kouassi"],
      ["prenoms", null, "Aya"],
      ["sexe", null, "Femme"],
      ["dateNaissance", null, "14/03/1981"],
      ["telephone", null, "+225 07 08 12 34 65"],
    ]);
    expect(inchanges).toEqual([]);
  });

  it("adresse effacée : avant → null", () => {
    expect(diffPatient(avant, { ...avant, adresse: null }).changements).toEqual([
      { champ: "adresse", libelle: "Adresse", avant: "Cocody Riviera 2, Abidjan", apres: null },
    ]);
  });

  it("fusionnerSurConflit : champs non touchés à jour, saisie de l'utilisateur conservée, conflit en faveur de la saisie", () => {
    const origine = { telephone: "0741296308", adresse: "Cocody Danga", nom: "Koffi" };
    const saisie = { telephone: "0741296308", adresse: "Cocody Danga Nord", nom: "Koffi" };
    const aJour = { telephone: "0741296309", adresse: "Riviera", nom: "Koffi" };
    expect(fusionnerSurConflit(saisie, origine, aJour)).toEqual({ telephone: "0741296309", adresse: "Cocody Danga Nord", nom: "Koffi" });
  });

  it("champsModifies : seulement ce qui change", () => {
    expect(champsModifies(avant, apres)).toEqual({ telephone: "+2250708123456", adresse: "Cocody Angré, 8ᵉ tranche, Abidjan" });
    expect(champsModifies(avant, avant)).toEqual({});
  });

  it("libelleAuditPatient", () => {
    expect(libelleAuditPatient({ nom: "Kouassi", prenoms: "Aya", numeroDossier: "P-00412" })).toBe("Kouassi Aya · n° P-00412");
  });
});

describe("liens", () => {
  it.each<[Parameters<typeof lienPatients>[0], string]>([
    [{}, "/patients"],
    [{ q: "  " }, "/patients"],
    [{ q: "Kou", page: 1 }, "/patients?q=Kou"],
    [{ q: "07 08", page: 2, patient: "p-412" }, "/patients?q=07+08&page=2&patient=p-412"],
    [{ patient: "p-412" }, "/patients?patient=p-412"],
  ])("lienPatients(%j) → %s", (etat, attendu) => {
    expect(lienPatients(etat)).toBe(attendu);
  });

  it("lienModifierPatient", () => {
    expect(lienModifierPatient("p-412")).toBe("/patients/modifier?patient=p-412");
  });
});

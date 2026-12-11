import { describe, expect, it } from "vitest";
import {
  ETAT_JOURNAL_DEFAUT,
  FILTRE_AUDIT_VIDE,
  filtreDeJournal,
  filtrerAudit,
  grouperParJour,
  lienEntiteAudit,
  lienJournal,
  lireEtatJournal,
  lireFiltresAudit,
  nombreFiltresActifs,
  plageJournal,
  type FiltreAudit,
} from "./audit";
import type { AuditEntry } from "./types";

type Entree = Pick<AuditEntry, "id" | "date" | "type" | "utilisateur">;

const entree = (id: string, date: string, type: AuditEntry["type"] = "Creation", utilisateurId: string | null = "u-ya"): Entree => ({
  id,
  date,
  type,
  utilisateur: { id: utilisateurId, nomComplet: utilisateurId ?? "inconnu@exemple.ci", role: utilisateurId ? "Secretaire" : null },
});

const ids = (entrees: readonly Entree[]) => entrees.map((e) => e.id);

describe("lireFiltresAudit", () => {
  const lire = (requete: string) => lireFiltresAudit(new URLSearchParams(requete));

  it("sans paramètre : aucun filtre", () => {
    expect(lire("page=2&taille=20")).toEqual({ ok: true, filtre: FILTRE_AUDIT_VIDE });
  });

  it("tous les filtres valides", () => {
    expect(lire("utilisateur=u-ya&type=Modification&du=2026-12-01&au=2026-12-07")).toEqual({
      ok: true,
      filtre: { utilisateur: "u-ya", type: "Modification", du: "2026-12-01", au: "2026-12-07" },
    });
  });

  it.each([
    ["type inconnu", "type=Suppression"],
    ["type en minuscules", "type=creation"],
    ["utilisateur mal formé", "utilisateur=u%20ya"],
    ["du sans au", "du=2026-12-01"],
    ["au sans du", "au=2026-12-07"],
    ["date inexistante", "du=2026-02-30&au=2026-03-01"],
    ["date mal formée", "du=07/12/2026&au=2026-12-07"],
    ["plage inversée", "du=2026-12-07&au=2026-12-01"],
    ["367 jours", "du=2026-01-01&au=2027-01-02"],
  ])("%s → refus", (_, requete) => {
    expect(lire(requete).ok).toBe(false);
  });

  it("borne exacte : 366 jours acceptés (année bissextile 2028)", () => {
    expect(lire("du=2028-01-01&au=2028-12-31").ok).toBe(true);
  });

  it("un seul jour (du = au) accepté", () => {
    expect(lire("du=2026-12-07&au=2026-12-07").ok).toBe(true);
  });
});

describe("filtrerAudit", () => {
  const journal = [
    entree("debut-jour", "2026-12-07T00:00:00Z"),
    entree("fin-veille", "2026-11-30T23:59:59Z"),
    entree("debut-mois", "2026-12-01T00:00:00Z", "Modification", "u-np"),
    entree("fin-periode", "2026-12-07T23:59:59Z", "Annulation"),
    entree("lendemain", "2026-12-08T00:00:00Z"),
    entree("inconnu", "2026-12-02T07:59:00Z", "ConnexionRefusee", null),
  ];
  const filtre = (f: Partial<FiltreAudit>): FiltreAudit => ({ ...FILTRE_AUDIT_VIDE, ...f });

  it("sans filtre : tout, dans l'ordre", () => {
    expect(ids(filtrerAudit(journal, FILTRE_AUDIT_VIDE))).toEqual(ids(journal));
  });

  it("bornes incluses : de 00h00 du premier jour à 23h59:59 du dernier (fuseau d'Abidjan)", () => {
    expect(ids(filtrerAudit(journal, filtre({ du: "2026-12-01", au: "2026-12-07" })))).toEqual(["debut-jour", "debut-mois", "fin-periode", "inconnu"]);
  });

  it("changement de mois et d'année", () => {
    const fin = [entree("31-dec", "2026-12-31T23:30:00Z"), entree("1-jan", "2027-01-01T00:10:00Z"), entree("2-jan", "2027-01-02T08:00:00Z")];
    expect(ids(filtrerAudit(fin, filtre({ du: "2026-12-31", au: "2027-01-01" })))).toEqual(["31-dec", "1-jan"]);
  });

  it("par type", () => {
    expect(ids(filtrerAudit(journal, filtre({ type: "Annulation" })))).toEqual(["fin-periode"]);
  });

  it("par utilisateur : une entrée sans auteur connu est écartée", () => {
    expect(ids(filtrerAudit(journal, filtre({ utilisateur: "u-np" })))).toEqual(["debut-mois"]);
    expect(ids(filtrerAudit(journal, filtre({ utilisateur: "u-ya" })))).not.toContain("inconnu");
  });

  it("filtres combinés", () => {
    expect(ids(filtrerAudit(journal, filtre({ utilisateur: "u-ya", type: "Creation", du: "2026-12-07", au: "2026-12-07" })))).toEqual(["debut-jour"]);
  });
});

describe("grouperParJour", () => {
  it("regroupe les entrées consécutives d'un même jour, dans l'ordre", () => {
    const groupes = grouperParJour([
      entree("a", "2026-12-07T09:14:00Z"),
      entree("b", "2026-12-07T00:00:00Z"),
      entree("c", "2026-12-05T17:20:00Z"),
      entree("d", "2026-11-30T23:59:59Z"),
    ]);
    expect(groupes.map((g) => [g.jour, ids(g.entrees)])).toEqual([
      ["2026-12-07", ["a", "b"]],
      ["2026-12-05", ["c"]],
      ["2026-11-30", ["d"]],
    ]);
  });

  it("liste vide → aucun groupe", () => {
    expect(grouperParJour([])).toEqual([]);
  });
});

describe("lireEtatJournal", () => {
  it("sans paramètre : état par défaut", () => {
    expect(lireEtatJournal({})).toEqual(ETAT_JOURNAL_DEFAUT);
  });

  it("valeurs valides", () => {
    expect(lireEtatJournal({ utilisateur: "u-ya", type: "Compte", periode: "30j", page: "3", entree: "a-418" })).toEqual({
      ...ETAT_JOURNAL_DEFAUT,
      utilisateur: "u-ya",
      type: "Compte",
      periode: "30j",
      page: 3,
      entree: "a-418",
    });
  });

  it("valeurs invalides ignorées", () => {
    expect(lireEtatJournal({ utilisateur: "<x>", type: "Tout", periode: "an", page: "-2", entree: ["a", "b"] })).toEqual(ETAT_JOURNAL_DEFAUT);
    expect(lireEtatJournal({ page: "0" }).page).toBe(1);
  });

  it("période personnalisée : du et au obligatoires, sinon période par défaut", () => {
    expect(lireEtatJournal({ periode: "perso", du: "2026-12-01" })).toMatchObject({ periode: "7j", du: null, au: null });
    expect(lireEtatJournal({ periode: "perso", du: "2026-12-01", au: "2026-13-01" })).toMatchObject({ periode: "7j" });
  });

  it("période personnalisée inversée : remise dans l'ordre", () => {
    expect(lireEtatJournal({ periode: "perso", du: "2026-12-07", au: "2026-11-30" })).toMatchObject({ periode: "perso", du: "2026-11-30", au: "2026-12-07" });
  });

  it("période personnalisée trop longue : ramenée à 366 jours depuis du", () => {
    expect(lireEtatJournal({ periode: "perso", du: "2026-01-01", au: "2028-01-01" })).toMatchObject({ du: "2026-01-01", au: "2027-01-01" });
  });

  it("du et au ignorés hors période personnalisée", () => {
    expect(lireEtatJournal({ periode: "30j", du: "2026-12-01", au: "2026-12-07" })).toMatchObject({ periode: "30j", du: null, au: null });
  });
});

describe("plageJournal", () => {
  it.each([
    ["aujourd'hui", "aujourdhui", "2026-12-07", { du: "2026-12-07", au: "2026-12-07" }],
    ["7 derniers jours : aujourd'hui compris", "7j", "2026-12-07", { du: "2026-12-01", au: "2026-12-07" }],
    ["7 derniers jours à cheval sur deux mois", "7j", "2026-12-03", { du: "2026-11-27", au: "2026-12-03" }],
    ["30 derniers jours", "30j", "2026-12-07", { du: "2026-11-08", au: "2026-12-07" }],
    ["30 derniers jours à cheval sur deux années", "30j", "2027-01-10", { du: "2026-12-12", au: "2027-01-10" }],
  ] as const)("%s", (_, periode, aujourdhui, attendu) => {
    expect(plageJournal({ periode, du: null, au: null }, aujourdhui)).toEqual(attendu);
  });

  it("personnalisée : la plage de l'URL", () => {
    expect(plageJournal({ periode: "perso", du: "2026-10-01", au: "2026-10-31" }, "2026-12-07")).toEqual({ du: "2026-10-01", au: "2026-10-31" });
  });

  it("filtreDeJournal reprend l'utilisateur, le type et la plage", () => {
    expect(filtreDeJournal({ ...ETAT_JOURNAL_DEFAUT, utilisateur: "u-ks", type: "Compte", periode: "aujourdhui" }, "2026-12-07")).toEqual({
      utilisateur: "u-ks",
      type: "Compte",
      du: "2026-12-07",
      au: "2026-12-07",
    });
  });
});

describe("nombreFiltresActifs", () => {
  it("compte les filtres différents des valeurs par défaut", () => {
    expect(nombreFiltresActifs(ETAT_JOURNAL_DEFAUT)).toBe(0);
    expect(nombreFiltresActifs({ utilisateur: "u-ya", type: "Annulation", periode: "aujourdhui" })).toBe(3);
    expect(nombreFiltresActifs({ utilisateur: null, type: null, periode: "7j" })).toBe(0);
  });
});

describe("lienJournal", () => {
  it("valeurs par défaut omises", () => {
    expect(lienJournal()).toBe("/admin/journal");
    expect(lienJournal(ETAT_JOURNAL_DEFAUT)).toBe("/admin/journal");
  });

  it("tous les paramètres", () => {
    expect(lienJournal({ utilisateur: "u-ya", type: "Modification", periode: "perso", du: "2026-11-30", au: "2026-12-07", page: 2, entree: "a-418" })).toBe(
      "/admin/journal?utilisateur=u-ya&type=Modification&periode=perso&du=2026-11-30&au=2026-12-07&page=2&entree=a-418",
    );
  });

  it("période prédéfinie : sans du ni au ; personnalisée incomplète : omise", () => {
    expect(lienJournal({ periode: "30j", du: "2026-12-01", au: "2026-12-07" })).toBe("/admin/journal?periode=30j");
    expect(lienJournal({ periode: "perso", du: "2026-12-01", au: null })).toBe("/admin/journal");
  });

  it("aller-retour avec lireEtatJournal", () => {
    const etat = { ...ETAT_JOURNAL_DEFAUT, type: "Conflit" as const, periode: "aujourdhui" as const, page: 4, entree: "a-d12" };
    const params = Object.fromEntries(new URL(lienJournal(etat), "http://x").searchParams);
    expect(lireEtatJournal(params)).toEqual(etat);
  });
});

describe("lienEntiteAudit", () => {
  it("patient, médecin, compte : un lien vers la fiche", () => {
    expect(lienEntiteAudit({ type: "Patient", id: "p-412", libelle: "" })?.href).toBe("/patients?patient=p-412");
    expect(lienEntiteAudit({ type: "Medecin", id: "m-bf", libelle: "" })?.href).toBe("/admin/medecins?medecin=m-bf");
    expect(lienEntiteAudit({ type: "Utilisateur", id: "u-pa", libelle: "" })?.href).toBe("/admin/comptes?compte=u-pa");
  });

  it("RDV, session ou élément sans identifiant : pas de lien", () => {
    expect(lienEntiteAudit({ type: "RendezVous", id: "r-0710", libelle: "" })).toBeNull();
    expect(lienEntiteAudit({ type: "Session", id: null, libelle: "" })).toBeNull();
    expect(lienEntiteAudit({ type: "Patient", id: null, libelle: "" })).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import {
  comparerComptes,
  compterFiltres,
  emailPris,
  fichesRattachables,
  filtrerComptes,
  genererMotDePasseTemporaire,
  lienComptes,
  lireFiltreComptes,
  normaliserEmail,
  refusProtectionCompte,
  refusRattachement,
  validerCompte,
} from "./comptes";
import type { Compte, Role } from "./types";

const compte = (id: string, role: Role, actif = true, nomComplet = id): Compte => ({
  id,
  nomComplet,
  email: `${id}@lespalmiers.ci`,
  role,
  actif,
  doitChangerMotDePasse: false,
  version: "v1",
});

describe("validerCompte", () => {
  it("normalise le nom et l’e-mail", () => {
    expect(validerCompte({ nomComplet: "  Tanoh   Fabienne ", email: " F.Tanoh@LesPalmiers.CI ", role: "Secretaire" })).toEqual({
      ok: true,
      donnees: { nomComplet: "Tanoh Fabienne", email: "f.tanoh@lespalmiers.ci", role: "Secretaire", medecinId: null },
    });
  });

  it("rôle Médecin : fiche obligatoire ; autre rôle : fiche interdite", () => {
    const sansFiche = validerCompte({ nomComplet: "Dr Kambiré Désiré", email: "d.kambire@lespalmiers.ci", role: "Medecin" });
    expect(!sansFiche.ok && sansFiche.erreurs.medecinId).toBe("Choisissez la fiche médecin à rattacher.");
    const avecFiche = validerCompte({ nomComplet: "Dr Kambiré Désiré", email: "d.kambire@lespalmiers.ci", role: "Medecin", medecinId: "m-kd" });
    expect(avecFiche.ok && avecFiche.donnees.medecinId).toBe("m-kd");
    const secretaire = validerCompte({ nomComplet: "Brou Rachelle", email: "r.brou@lespalmiers.ci", role: "Secretaire", medecinId: "m-kd" });
    expect(!secretaire.ok && secretaire.erreurs.medecinId).toBe("Seul un compte Médecin se rattache à une fiche médecin.");
  });

  it.each<[string, Record<string, unknown>, string[]]>([
    ["vide", {}, ["email", "nomComplet", "role"]],
    ["e-mail sans domaine", { nomComplet: "Assi Prisca", email: "p.assi@", role: "Admin" }, ["email"]],
    ["rôle inconnu", { nomComplet: "Assi Prisca", email: "p.assi@lespalmiers.ci", role: "SuperAdmin" }, ["role"]],
    ["nom avec chiffres", { nomComplet: "Assi 2", email: "p.assi@lespalmiers.ci", role: "Admin" }, ["nomComplet"]],
    ["nom trop long", { nomComplet: "A".repeat(121), email: "p.assi@lespalmiers.ci", role: "Admin" }, ["nomComplet"]],
    ["e-mail trop long", { nomComplet: "Assi Prisca", email: `${"a".repeat(310)}@lespalmiers.ci`, role: "Admin" }, ["email"]],
  ])("refuse : %s", (_, corps, champs) => {
    const r = validerCompte(corps);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.erreurs).sort()).toEqual(champs);
  });
});

describe("e-mail unique sans tenir compte de la casse", () => {
  const comptes = [{ id: "u-1", email: "Y.Adjoua@lespalmiers.ci" }];
  it("détecte la même adresse à la casse près, sauf pour le compte lui-même", () => {
    expect(normaliserEmail("  A@B.CI ")).toBe("a@b.ci");
    expect(emailPris("y.adjoua@LESPALMIERS.ci", comptes)).toBe(true);
    expect(emailPris("y.adjoua@lespalmiers.ci", comptes, "u-1")).toBe(false);
    expect(emailPris("autre@lespalmiers.ci", comptes)).toBe(false);
  });
});

describe("protections", () => {
  const admin = compte("u-admin", "Admin");
  const admin2 = compte("u-admin2", "Admin");
  const adminInactif = compte("u-admin3", "Admin", false);
  const sec = compte("u-sec", "Secretaire");

  it("un Admin ne peut ni se désactiver ni retirer son rôle Admin (priorité sur « dernier Admin »)", () => {
    expect(refusProtectionCompte("u-admin", admin, { type: "actif", actif: false }, [admin])).toBe("soi-meme-desactivation");
    expect(refusProtectionCompte("u-admin", admin, { type: "role", role: "Secretaire" }, [admin, admin2])).toBe("soi-meme-role");
    expect(refusProtectionCompte("u-admin", admin, { type: "reinitialisation" }, [admin])).toBe("soi-meme-reinitialisation");
  });

  it("il reste toujours un Admin actif (un Admin désactivé ne compte pas)", () => {
    expect(refusProtectionCompte("u-x", admin, { type: "actif", actif: false }, [admin, adminInactif, sec])).toBe("dernier-admin");
    expect(refusProtectionCompte("u-x", admin, { type: "role", role: "Medecin" }, [admin, sec])).toBe("dernier-admin");
    expect(refusProtectionCompte("u-admin2", admin, { type: "actif", actif: false }, [admin, admin2])).toBeNull();
  });

  it("actions toujours permises : réactiver, passer Admin, garder Admin, toucher un non-Admin", () => {
    expect(refusProtectionCompte("u-admin", adminInactif, { type: "actif", actif: true }, [admin, adminInactif])).toBeNull();
    expect(refusProtectionCompte("u-admin", sec, { type: "role", role: "Admin" }, [admin, sec])).toBeNull();
    expect(refusProtectionCompte("u-admin", admin, { type: "role", role: "Admin" }, [admin])).toBeNull();
    expect(refusProtectionCompte("u-admin", sec, { type: "actif", actif: false }, [admin, sec])).toBeNull();
    expect(refusProtectionCompte("u-admin", sec, { type: "reinitialisation" }, [admin, sec])).toBeNull();
    // Rôle retiré à un Admin déjà désactivé : il n'était pas compté.
    expect(refusProtectionCompte("u-admin", adminInactif, { type: "role", role: "Secretaire" }, [admin, adminInactif])).toBeNull();
  });
});

describe("rattachement à une fiche médecin", () => {
  const medecins = [
    { id: "m-kd", nom: "Kambiré", prenoms: "Désiré", utilisateurId: null },
    { id: "m-km", nom: "Koné", prenoms: "Mariam", utilisateurId: "u-km" },
    { id: "m-bf", nom: "Bamba", prenoms: "Fatou", utilisateurId: undefined },
  ];

  it("fiches libres, plus celle du compte lui-même, triées", () => {
    expect(fichesRattachables(medecins).map((m) => m.id)).toEqual(["m-bf", "m-kd"]);
    expect(fichesRattachables(medecins, "u-km").map((m) => m.id)).toEqual(["m-bf", "m-kd", "m-km"]);
  });

  it("refus", () => {
    expect(refusRattachement("Medecin", "m-kd", medecins)).toBeNull();
    expect(refusRattachement("Medecin", "m-km", medecins, "u-km")).toBeNull();
    expect(refusRattachement("Medecin", "m-km", medecins)).toBe("Cette fiche médecin est déjà rattachée à un autre compte.");
    expect(refusRattachement("Medecin", "m-zz", medecins)).toBe("Cette fiche médecin n’existe pas.");
    expect(refusRattachement("Medecin", null, medecins)).toBe("Choisissez la fiche médecin à rattacher.");
    expect(refusRattachement("Secretaire", "m-kd", medecins)).toBe("Seul un compte Médecin se rattache à une fiche médecin.");
    expect(refusRattachement("Admin", null, medecins)).toBeNull();
  });
});

describe("mot de passe temporaire", () => {
  it("un mot et quatre chiffres (1000 à 9999)", () => {
    expect(genererMotDePasseTemporaire(() => 0)).toBe("Baobab-1000");
    expect(genererMotDePasseTemporaire((n) => n - 1)).toBe("Ebene-9999");
  });
});

describe("liste", () => {
  const comptes = [
    compte("u-1", "Medecin", true, "Dr Bamba Fatou"),
    compte("u-2", "Secretaire", false, "Assi Prisca"),
    compte("u-3", "Admin", true, "Kouadio Serge"),
    compte("u-4", "Secretaire", true, "Yapi Adjoua"),
    compte("u-5", "Medecin", false, "Dr Ehui Clarisse"),
    compte("u-6", "Medecin", true, "Dr Ahoua Jean"),
  ];

  it("filtres : rôles = comptes actifs, désactivés à part", () => {
    expect(compterFiltres(comptes)).toEqual({ tous: 6, Admin: 1, Secretaire: 1, Medecin: 2, desactives: 2 });
    expect(filtrerComptes(comptes, "desactives").map((c) => c.id)).toEqual(["u-2", "u-5"]);
  });

  it("tri : actifs, rôle, nom sans « Dr »", () => {
    expect([...comptes].sort(comparerComptes).map((c) => c.id)).toEqual(["u-3", "u-4", "u-6", "u-1", "u-2", "u-5"]);
  });

  it("filtre lu dans l’URL, liens", () => {
    expect(lireFiltreComptes("Medecin")).toBe("Medecin");
    expect(lireFiltreComptes("x")).toBe("tous");
    expect(lireFiltreComptes(null)).toBe("tous");
    expect(lienComptes()).toBe("/admin/comptes");
    expect(lienComptes({ filtre: "tous", compte: "u-1" })).toBe("/admin/comptes?compte=u-1");
    expect(lienComptes({ filtre: "desactives", compte: "u-2" })).toBe("/admin/comptes?filtre=desactives&compte=u-2");
    expect(lienComptes({ nouveau: true, medecin: "m-kd", compte: "u-1" })).toBe("/admin/comptes?nouveau=1&medecin=m-kd");
  });
});

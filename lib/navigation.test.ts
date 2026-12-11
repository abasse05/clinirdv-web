import { describe, expect, it } from "vitest";
import { NAVIGATION, cheminConnexion, cheminRetourSur, entreeActive, isActive, roleAutorise } from "./navigation";
import { ROLES, type Role } from "./types";

describe("isActive", () => {
  it.each<[string, string, boolean]>([
    ["/", "/", true],
    ["/agenda", "/", false],
    ["/agenda", "/agenda", true],
    ["/agenda/2026-12-07", "/agenda", true],
    ["/agendas", "/agenda", false],
    ["/admin", "/admin/journal", false],
  ])("isActive(%s, %s) → %s", (chemin, href, attendu) => {
    expect(isActive(chemin, href)).toBe(attendu);
  });
});

describe("entreeActive", () => {
  const gestion = NAVIGATION.Admin.tabs.find((t) => t.label === "Gestion")!;
  it("l'onglet Gestion est actif sur les médecins et sur les comptes", () => {
    expect(entreeActive("/admin/medecins", gestion)).toBe(true);
    expect(entreeActive("/admin/comptes", gestion)).toBe(true);
    expect(entreeActive("/admin/journal", gestion)).toBe(false);
  });
  it("dans la barre latérale, Médecins et Comptes restent distincts", () => {
    const comptes = NAVIGATION.Admin.sidebar.find((t) => t.href === "/admin/comptes")!;
    const medecins = NAVIGATION.Admin.sidebar.find((t) => t.href === "/admin/medecins")!;
    expect(entreeActive("/admin/comptes", comptes)).toBe(true);
    expect(entreeActive("/admin/comptes", medecins)).toBe(false);
  });
});

describe("roleAutorise", () => {
  const S = "Secretaire", M = "Medecin", A = "Admin";
  it.each<[string, Record<Role, boolean | null>]>([
    ["/", { [S]: true, [M]: true, [A]: true }],
    ["/agenda", { [S]: true, [M]: true, [A]: true }],
    ["/agenda/2026-12-07", { [S]: true, [M]: true, [A]: true }],
    ["/patients/p-12", { [S]: true, [M]: true, [A]: true }],
    ["/patients", { [S]: true, [M]: true, [A]: true }],
    ["/patients/nouveau", { [S]: true, [M]: false, [A]: true }],
    ["/patients/modifier", { [S]: true, [M]: false, [A]: true }],
    ["/patients/nouveaux", { [S]: true, [M]: true, [A]: true }],
    ["/compte", { [S]: true, [M]: true, [A]: true }],
    ["/acces-refuse", { [S]: true, [M]: true, [A]: true }],
    ["/rendez-vous/nouveau", { [S]: true, [M]: false, [A]: true }],
    ["/rendez-vous/nouveau/etape-2", { [S]: true, [M]: false, [A]: true }],
    ["/admin", { [S]: false, [M]: false, [A]: true }],
    ["/admin/journal", { [S]: false, [M]: false, [A]: true }],
    ["/admin/comptes/u-np", { [S]: false, [M]: false, [A]: true }],
    ["/adminx", { [S]: null, [M]: null, [A]: null }],
    ["/rendez-vous", { [S]: null, [M]: null, [A]: null }],
    ["/inconnu", { [S]: null, [M]: null, [A]: null }],
  ])("%s", (chemin, attendus) => {
    for (const role of ROLES) expect(roleAutorise(chemin, role), role).toBe(attendus[role]);
  });

  it("chaque entrée de navigation est ouverte au rôle qui la voit", () => {
    for (const role of ROLES) {
      const { sidebar, tabs } = NAVIGATION[role];
      for (const { href } of [...sidebar, ...tabs]) expect(roleAutorise(href, role), `${role} ${href}`).toBe(true);
    }
  });

  it("« Nouveau rendez-vous » figure dans la barre latérale de la Secrétaire et de l’Admin, pas du Médecin", () => {
    const voit = (role: Role) => NAVIGATION[role].sidebar.some((e) => e.href === "/rendez-vous/nouveau");
    expect(voit("Secretaire")).toBe(true);
    expect(voit("Admin")).toBe(true);
    expect(voit("Medecin")).toBe(false);
  });

  it("la barre d’onglets mobile garde 4 entrées au plus", () => {
    for (const role of ROLES) expect(NAVIGATION[role].tabs.length, role).toBeLessThanOrEqual(4);
  });
});

describe("cheminRetourSur (pas de redirection ouverte)", () => {
  it.each<[string, string]>([
    ["/agenda", "/agenda"],
    ["/", "/"],
    ["/agenda?date=2026-12-07&vue=semaine#rdv-12", "/agenda?date=2026-12-07&vue=semaine#rdv-12"],
    ["/patients/p-12", "/patients/p-12"],
    ["/connexions", "/connexions"],
    ["/../../etc/passwd", "/etc/passwd"],
    ["/./agenda", "/agenda"],
    ["/%2F%2Fevil.example", "/%2F%2Fevil.example"],
  ])("%j accepté → %j", (valeur, attendu) => {
    expect(cheminRetourSur(valeur)).toBe(attendu);
  });

  it.each<[string, string | null | undefined]>([
    ["null", null],
    ["undefined", undefined],
    ["vide", ""],
    ["chemin relatif", "agenda"],
    ["espace en tête", " /agenda"],
    ["schéma-relatif //", "//evil.example"],
    ["// seul", "//"],
    ["///", "///evil.example"],
    ["barre inverse après /", "/\\evil.example"],
    ["deux barres inverses", "\\\\evil.example"],
    ["barre inverse au milieu", "/agenda\\..\\..\\evil"],
    ["URL absolue https", "https://evil.example/agenda"],
    ["URL absolue http", "http://interne.invalid/agenda"],
    ["javascript:", "javascript:alert(1)"],
    ["data:", "data:text/html,<script>alert(1)</script>"],
    ["tabulation", "/\t/evil.example"],
    ["saut de ligne", "/agenda\n"],
    ["retour chariot", "/\r/evil.example"],
    ["caractère nul", "/agenda\u0000"],
    ["DEL", "/agenda\u007f"],
    ["page de connexion", "/connexion"],
    ["page de connexion avec retour", "/connexion?retour=/agenda"],
    ["sous-page de connexion", "/connexion/x"],
    ["plus de 2048 caractères", `/${"a".repeat(2048)}`],
  ])("%s → refusé", (_, valeur) => {
    expect(cheminRetourSur(valeur)).toBeNull();
  });

  it("2048 caractères : accepté (limite)", () => {
    const valeur = `/${"a".repeat(2047)}`;
    expect(cheminRetourSur(valeur)).toBe(valeur);
  });
});

describe("cheminConnexion", () => {
  it.each<[string, string | null | undefined, boolean, string]>([
    ["sans retour", null, false, "/connexion"],
    ["accueil omis", "/", false, "/connexion"],
    ["retour encodé", "/agenda", false, "/connexion?retour=%2Fagenda"],
    ["retour avec paramètres", "/agenda?date=2026-12-07", false, "/connexion?retour=%2Fagenda%3Fdate%3D2026-12-07"],
    ["session expirée", null, true, "/connexion?expiree=1"],
    ["retour et session expirée", "/patients", true, "/connexion?retour=%2Fpatients&expiree=1"],
    ["retour dangereux abandonné, expiree gardé", "//evil.example", true, "/connexion?expiree=1"],
    ["retour vers la connexion abandonné", "/connexion", false, "/connexion"],
  ])("%s", (_, retour, expiree, attendu) => {
    expect(cheminConnexion(retour, expiree)).toBe(attendu);
  });
});

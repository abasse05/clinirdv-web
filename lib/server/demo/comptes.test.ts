import { beforeEach, describe, expect, it } from "vitest";
import { COMPTE_TEMPORAIRE_DEMO, MOT_DE_PASSE_DEMO } from "../comptes-demo";
import { creerCompte, lireCompteParId, lireComptes, modifierCompte, reinitialiserMotDePasse, verifierIdentifiants } from "./comptes";
import { lireMedecinParId } from "./magasin";

/*
 * Comptes de démonstration (lib/server/demo/comptes.ts) : empreintes, mot de passe temporaire, génération,
 * rattachement aux fiches médecins. Remis à neuf avant chaque test, comme au redémarrage du serveur.
 */
beforeEach(() => {
  delete (globalThis as Record<symbol, unknown>)[Symbol.for("clinirdv.comptes-demo")];
  delete (globalThis as Record<symbol, unknown>)[Symbol.for("clinirdv.magasin-demo")];
});

const MAINTENANT = new Date("2026-12-07T09:20:00Z");

describe("vue publique", () => {
  it("aucune empreinte, aucun sel, aucune génération dans un compte renvoyé", () => {
    for (const c of lireComptes()) {
      expect(Object.keys(c).sort()).toEqual(
        ["actif", "derniereConnexion", "desactiveLe", "doitChangerMotDePasse", "email", "id", "medecinId", "nomComplet", "role", "version"],
      );
    }
  });
});

describe("création", () => {
  it("compte Médecin : temporaire renvoyé une fois, fiche rattachée, connexion avec le temporaire", () => {
    const { compte, motDePasseTemporaire } = creerCompte({ nomComplet: "Dr Kambiré Désiré", email: "D.Kambire@lespalmiers.ci", role: "Medecin", medecinId: "m-kd" });
    expect(compte).toMatchObject({ id: "u-101", email: "d.kambire@lespalmiers.ci", role: "Medecin", medecinId: "m-kd", actif: true, doitChangerMotDePasse: true, derniereConnexion: null });
    expect(motDePasseTemporaire).toMatch(/^[A-Z][a-z]+-\d{4}$/);
    expect(JSON.stringify(lireComptes())).not.toContain(motDePasseTemporaire);
    expect(lireMedecinParId("m-kd")?.utilisateurId).toBe("u-101");
    expect(verifierIdentifiants("d.kambire@lespalmiers.ci", motDePasseTemporaire, MAINTENANT)?.compte.id).toBe("u-101");
  });
});

describe("modification", () => {
  it("version contrôlée ; désactivation datée, réactivation", () => {
    const c = lireCompteParId("u-tf")!;
    expect(modifierCompte("u-tf", "x", { actif: false }, MAINTENANT)).toEqual({ ok: false, raison: "version" });
    const off = modifierCompte("u-tf", c.version, { actif: false }, MAINTENANT);
    expect(off.ok && off.compte).toMatchObject({ actif: false, desactiveLe: "2026-12-07T09:20:00.000Z" });
    expect(verifierIdentifiants("f.tanoh@lespalmiers.ci", MOT_DE_PASSE_DEMO, MAINTENANT)).toBeNull();
    const on = modifierCompte("u-tf", off.ok ? off.compte.version : "", { actif: true }, MAINTENANT);
    expect(on.ok && on.compte).toMatchObject({ actif: true, desactiveLe: null });
  });

  it("Médecin → Secrétaire : fiche détachée ; Secrétaire → Médecin : fiche rattachée", () => {
    const np = lireCompteParId("u-np")!;
    const r = modifierCompte("u-np", np.version, { role: "Secretaire", medecinId: null }, MAINTENANT);
    expect(r.ok && r.compte.medecinId).toBeNull();
    expect(lireMedecinParId("m-np")?.utilisateurId).toBeNull();
    const r2 = modifierCompte("u-np", r.ok ? r.compte.version : "", { role: "Medecin", medecinId: "m-kd" }, MAINTENANT);
    expect(r2.ok && r2.compte.medecinId).toBe("m-kd");
    expect(lireMedecinParId("m-kd")?.utilisateurId).toBe("u-np");
  });
});

describe("réinitialisation", () => {
  it("nouveau temporaire, ancien mot de passe refusé", () => {
    const c = lireCompteParId("u-ya")!;
    const r = reinitialiserMotDePasse("u-ya", c.version);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.compte.doitChangerMotDePasse).toBe(true);
    expect(verifierIdentifiants("secretariat@lespalmiers.ci", MOT_DE_PASSE_DEMO, MAINTENANT)).toBeNull();
    expect(verifierIdentifiants("secretariat@lespalmiers.ci", r.motDePasseTemporaire, MAINTENANT)?.compte.id).toBe("u-ya");
  });

  it("compte temporaire de démo : connexion avec son mot de passe", () => {
    expect(verifierIdentifiants(COMPTE_TEMPORAIRE_DEMO.email, COMPTE_TEMPORAIRE_DEMO.motDePasse, MAINTENANT)?.compte.doitChangerMotDePasse).toBe(true);
  });
});

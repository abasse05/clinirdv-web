import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Session signée (lib/server/session.ts), testée par son interface publique.
 * `next/headers` est remplacé par un pot de cookies en mémoire, `next/navigation` par un `redirect`
 * qui lève une erreur portant le chemin (comme le vrai, qui interrompt le rendu).
 */
const pot = vi.hoisted(() => new Map<string, { value: string; options?: Record<string, unknown> }>());

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (nom: string) => (pot.has(nom) ? { name: nom, value: pot.get(nom)!.value } : undefined),
    set: (nom: string, value: string, options?: Record<string, unknown>) => void pot.set(nom, { value, options }),
    delete: (o: string | { name: string }) => void pot.delete(typeof o === "string" ? o : o.name),
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: (chemin: string) => {
    throw new Error(`redirect:${chemin}`);
  },
}));

import { MOT_DE_PASSE_DEMO } from "./comptes-demo";
import { exigerRole, fermerSession, lireEtatSession, lireSession, ouvrirSession } from "./session";

const COOKIE = "clinirdv_session";
const SECRET = "secret-de-test-pour-vitest-0123456789-abcdefghij";
const ADMIN = { email: "s.kouadio@lespalmiers.ci", session: { id: "u-ks", nomComplet: "Kouadio Serge", role: "Admin" } };
const HUIT_HEURES_MS = 8 * 60 * 60 * 1000;

/* Signature indépendante, avec le même secret : fabrique des cookies « authentiques » au contenu choisi. */
const base64url = (octets: Uint8Array | string) => Buffer.from(octets).toString("base64url");
async function signerAvecLeSecret(charge: string): Promise<string> {
  const cle = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", cle, new TextEncoder().encode(charge)));
  return `${charge}.${base64url(signature)}`;
}
const dansUneHeure = () => Math.floor(Date.now() / 1000) + 3600;
const poser = (valeur: string) => pot.set(COOKIE, { value: valeur });
const valeurCookie = () => pot.get(COOKIE)?.value;

beforeEach(() => {
  pot.clear();
  vi.stubEnv("SESSION_SECRET", SECRET);
  vi.stubEnv("AUTH_MODE", "demo");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("ouvrirSession", () => {
  it("identifiants de démo valides → session et cookie httpOnly, Secure, SameSite=Lax, 32 h", async () => {
    expect(await ouvrirSession(ADMIN.email, MOT_DE_PASSE_DEMO)).toEqual(ADMIN.session);
    expect(pot.get(COOKIE)?.options).toEqual({ httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 8 * 3600 + 24 * 3600 });
  });

  it("e-mail normalisé (casse, espaces)", async () => {
    expect(await ouvrirSession("  S.Kouadio@LesPalmiers.CI ", MOT_DE_PASSE_DEMO)).toEqual(ADMIN.session);
  });

  it.each<[string, string, string]>([
    ["mauvais mot de passe", ADMIN.email, "palmiers2026!"],
    ["e-mail inconnu", "inconnu@lespalmiers.ci", MOT_DE_PASSE_DEMO],
    ["mot de passe vide", ADMIN.email, ""],
  ])("%s → null, aucun cookie", async (_, email, motDePasse) => {
    expect(await ouvrirSession(email, motDePasse)).toBeNull();
    expect(pot.size).toBe(0);
  });

  it("hors mode démo → null, même avec les bons identifiants", async () => {
    vi.stubEnv("AUTH_MODE", "");
    expect(await ouvrirSession(ADMIN.email, MOT_DE_PASSE_DEMO)).toBeNull();
    expect(pot.size).toBe(0);
  });

  it("le cookie ne contient que l’identité et l’expiration, sans mot de passe", async () => {
    await ouvrirSession(ADMIN.email, MOT_DE_PASSE_DEMO);
    const contenu = JSON.parse(Buffer.from(valeurCookie()!.split(".")[0], "base64url").toString("utf8"));
    expect(Object.keys(contenu).sort()).toEqual(["exp", "id", "nomComplet", "role"]);
  });
});

describe("lireEtatSession : signature et contenu", () => {
  it("cookie valide → session, perimee faux", async () => {
    await ouvrirSession(ADMIN.email, MOT_DE_PASSE_DEMO);
    expect(await lireEtatSession()).toEqual({ session: ADMIN.session, perimee: false });
    expect(await lireSession()).toEqual(ADMIN.session);
  });

  it("aucun cookie → pas de session, perimee faux (jamais connecté)", async () => {
    expect(await lireEtatSession()).toEqual({ session: null, perimee: false });
  });

  it("la signature indépendante du test est acceptée (contrôle de l’outil de test)", async () => {
    poser(await signerAvecLeSecret(base64url(JSON.stringify({ ...ADMIN.session, exp: dansUneHeure() }))));
    expect(await lireSession()).toEqual(ADMIN.session);
  });

  it("signature modifiée → refusée, perimee vrai", async () => {
    await ouvrirSession(ADMIN.email, MOT_DE_PASSE_DEMO);
    const [charge, signature] = valeurCookie()!.split(".");
    // Premier caractère : ses 6 bits comptent (le dernier porte des bits de remplissage ignorés au décodage).
    const premier = signature[0] === "A" ? "B" : "A";
    poser(`${charge}.${premier}${signature.slice(1)}`);
    expect(await lireEtatSession()).toEqual({ session: null, perimee: true });
  });

  it("contenu modifié (rôle élevé) avec l’ancienne signature → refusé", async () => {
    await ouvrirSession("secretariat@lespalmiers.ci", MOT_DE_PASSE_DEMO);
    const [charge, signature] = valeurCookie()!.split(".");
    const contenu = JSON.parse(Buffer.from(charge, "base64url").toString("utf8"));
    poser(`${base64url(JSON.stringify({ ...contenu, role: "Admin" }))}.${signature}`);
    expect(await lireEtatSession()).toEqual({ session: null, perimee: true });
  });

  it("signé avec un autre secret → refusé", async () => {
    const cle = await crypto.subtle.importKey("raw", new TextEncoder().encode(`${SECRET}-autre`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const charge = base64url(JSON.stringify({ ...ADMIN.session, exp: dansUneHeure() }));
    const signature = new Uint8Array(await crypto.subtle.sign("HMAC", cle, new TextEncoder().encode(charge)));
    poser(`${charge}.${base64url(signature)}`);
    expect(await lireEtatSession()).toEqual({ session: null, perimee: true });
  });

  it.each<[string, string]>([
    ["sans point", "abc"],
    ["trois parties", "a.b.c"],
    ["charge vide", ".abc"],
    ["signature hors base64url", "abc.ab+c/"],
    ["chaîne quelconque", "n’importe quoi"],
  ])("forme invalide (%s) → refusée, perimee vrai", async (_, valeur) => {
    poser(valeur);
    expect(await lireEtatSession()).toEqual({ session: null, perimee: true });
  });

  it.each<[string, () => string]>([
    ["rôle inconnu", () => JSON.stringify({ ...ADMIN.session, role: "SuperAdmin", exp: dansUneHeure() })],
    ["exp absent", () => JSON.stringify(ADMIN.session)],
    ["exp en texte", () => JSON.stringify({ ...ADMIN.session, exp: String(dansUneHeure()) })],
    ["id vide", () => JSON.stringify({ ...ADMIN.session, id: "", exp: dansUneHeure() })],
    ["nomComplet absent", () => JSON.stringify({ id: "u-ks", role: "Admin", exp: dansUneHeure() })],
    ["JSON cassé", () => "{\"id\":"],
    ["JSON null", () => "null"],
  ])("signé mais contenu invalide (%s) → refusé", async (_, contenu) => {
    poser(await signerAvecLeSecret(base64url(contenu())));
    expect(await lireEtatSession()).toEqual({ session: null, perimee: true });
  });
});

describe("expiration (8 h)", () => {
  const OUVERTURE = new Date("2026-12-07T08:00:00Z");

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(OUVERTURE);
    await ouvrirSession(ADMIN.email, MOT_DE_PASSE_DEMO);
  });

  it("8 h − 1 s après l’ouverture → encore valide", async () => {
    vi.setSystemTime(OUVERTURE.getTime() + HUIT_HEURES_MS - 1000);
    expect(await lireSession()).toEqual(ADMIN.session);
  });

  it("8 h pile → expirée, perimee vrai", async () => {
    vi.setSystemTime(OUVERTURE.getTime() + HUIT_HEURES_MS);
    expect(await lireEtatSession()).toEqual({ session: null, perimee: true });
  });

  it("le lendemain → expirée", async () => {
    vi.setSystemTime(OUVERTURE.getTime() + 24 * 3600 * 1000);
    expect(await lireSession()).toBeNull();
  });
});

describe("exigerRole et fermerSession", () => {
  it("sans session → redirection vers /connexion", async () => {
    await expect(exigerRole(["Admin"])).rejects.toThrow("redirect:/connexion");
  });

  it("rôle non autorisé → redirection vers /acces-refuse", async () => {
    await ouvrirSession("n.paul@lespalmiers.ci", MOT_DE_PASSE_DEMO);
    await expect(exigerRole(["Secretaire", "Admin"])).rejects.toThrow("redirect:/acces-refuse");
  });

  it("rôle autorisé → la session", async () => {
    await ouvrirSession(ADMIN.email, MOT_DE_PASSE_DEMO);
    await expect(exigerRole(["Admin"])).resolves.toEqual(ADMIN.session);
  });

  it("fermerSession supprime le cookie", async () => {
    await ouvrirSession(ADMIN.email, MOT_DE_PASSE_DEMO);
    await fermerSession();
    expect(pot.has(COOKIE)).toBe(false);
    expect(await lireEtatSession()).toEqual({ session: null, perimee: false });
  });
});

describe("SESSION_SECRET", () => {
  it.each<[string, string | undefined]>([
    ["trop court (31 caractères)", "a".repeat(31)],
    ["absent", undefined],
  ])("%s → erreur explicite", async (_, secret) => {
    vi.resetModules();
    vi.stubEnv("SESSION_SECRET", secret);
    const session = await import("./session");
    await expect(session.ouvrirSession(ADMIN.email, MOT_DE_PASSE_DEMO)).rejects.toThrow(/SESSION_SECRET/);
  });
});

import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ROUTE_ACCES_REFUSE, ROUTE_CONNEXION } from "@/lib/navigation";
import { ROLES, type Role, type SessionUtilisateur } from "@/lib/types";
import { COMPTES_DEMO, MOT_DE_PASSE_DEMO, modeDemoActif } from "./comptes-demo";

/*
 * Session de l'utilisateur, côté serveur uniquement.
 *
 * Interface publique (stable) : ouvrirSession, lireSession, lireEtatSession, fermerSession, exigerRole.
 * Phase démo : un cookie httpOnly `clinirdv_session` contenant { id, nomComplet, role, exp }
 * signé en HMAC-SHA256 (Web Crypto) avec SESSION_SECRET.
 * Au branchement de l'API .NET, seul l'intérieur de ce fichier change : ouvrirSession appellera
 * l'API et stockera les jetons d'accès et de rafraîchissement dans des cookies httpOnly.
 */

export type { SessionUtilisateur };

const NOM_COOKIE = "clinirdv_session";
/** Validité de la session (champ `exp` signé). */
const DUREE_SECONDES = 8 * 60 * 60;
/**
 * Le cookie survit 24 h à la session : une fois `exp` dépassé il ne donne plus aucun accès,
 * mais il est encore envoyé, ce qui permet de distinguer « session expirée » de « jamais connecté ».
 */
const MARGE_COOKIE_SECONDES = 24 * 60 * 60;

type ContenuSession = SessionUtilisateur & { exp: number };

/* ------------------------------------------------------------------ */
/* Interface publique                                                  */
/* ------------------------------------------------------------------ */

/**
 * Vérifie les identifiants et pose la session (route handler ou Server Function uniquement).
 * Renvoie `null` si les identifiants sont refusés, sans préciser pourquoi.
 */
export async function ouvrirSession(email: string, motDePasse: string): Promise<SessionUtilisateur | null> {
  // Tant que l'API n'est pas branchée, seule la démo explicite permet de se connecter.
  if (!modeDemoActif()) return null;

  const emailNormalise = email.trim().toLowerCase();
  const compte = COMPTES_DEMO.find((c) => c.email === emailNormalise);
  // La comparaison du mot de passe a lieu même si le compte est inconnu (durée homogène).
  const motDePasseValide = await egalEnTempsConstant(motDePasse, MOT_DE_PASSE_DEMO);
  if (!compte || !motDePasseValide) return null;

  const utilisateur: SessionUtilisateur = { id: compte.id, nomComplet: compte.nomComplet, role: compte.role };
  const contenu: ContenuSession = { ...utilisateur, exp: Math.floor(Date.now() / 1000) + DUREE_SECONDES };

  (await cookies()).set(NOM_COOKIE, await signer(contenu), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: DUREE_SECONDES + MARGE_COOKIE_SECONDES,
  });
  return utilisateur;
}

/**
 * Session courante (Server Component, route handler, proxy).
 * `null` si le cookie est absent, falsifié, mal formé ou expiré.
 */
export async function lireSession(): Promise<SessionUtilisateur | null> {
  return (await lireEtatSession()).session;
}

/**
 * Session courante et raison de son absence.
 * `perimee` : un cookie de session est présent mais refusé (expiré, falsifié ou mal formé) ;
 * faux si l'utilisateur n'a simplement pas de cookie.
 */
export async function lireEtatSession(): Promise<{ session: SessionUtilisateur | null; perimee: boolean }> {
  const valeur = (await cookies()).get(NOM_COOKIE)?.value;
  if (!valeur) return { session: null, perimee: false };
  const contenu = await verifier(valeur);
  if (!contenu) return { session: null, perimee: true };
  return { session: { id: contenu.id, nomComplet: contenu.nomComplet, role: contenu.role }, perimee: false };
}

/** Supprime la session (route handler ou Server Function uniquement). */
export async function fermerSession(): Promise<void> {
  (await cookies()).delete({ name: NOM_COOKIE, path: "/", httpOnly: true, secure: true, sameSite: "lax" });
}

/**
 * Garde pour les pages et layouts : redirige vers /connexion sans session,
 * vers /acces-refuse si le rôle n'est pas autorisé. Pour un route handler, utiliser `protegerRoute`.
 */
export async function exigerRole(roles: readonly Role[]): Promise<SessionUtilisateur> {
  const session = await lireSession();
  if (!session) redirect(ROUTE_CONNEXION);
  if (!roles.includes(session.role)) redirect(ROUTE_ACCES_REFUSE);
  return session;
}

/* ------------------------------------------------------------------ */
/* Signature HMAC-SHA256 (Web Crypto)                                  */
/* ------------------------------------------------------------------ */

const encodeur = new TextEncoder();
let clePromise: Promise<CryptoKey> | null = null;

function cle(): Promise<CryptoKey> {
  if (!clePromise) {
    const secret = process.env.SESSION_SECRET;
    if (!secret || secret.length < 32) {
      throw new Error("SESSION_SECRET est absent ou trop court (32 caractères minimum). Voir .env.example.");
    }
    clePromise = crypto.subtle.importKey("raw", encodeur.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
      "sign",
      "verify",
    ]);
  }
  return clePromise;
}

async function signer(contenu: ContenuSession): Promise<string> {
  const charge = versBase64Url(encodeur.encode(JSON.stringify(contenu)));
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await cle(), encodeur.encode(charge)));
  return `${charge}.${versBase64Url(signature)}`;
}

async function verifier(valeur: string): Promise<ContenuSession | null> {
  const parties = valeur.split(".");
  if (parties.length !== 2) return null;
  const [charge, signatureTexte] = parties;
  const signature = depuisBase64Url(signatureTexte);
  if (!charge || !signature) return null;

  const valide = await crypto.subtle.verify("HMAC", await cle(), signature, encodeur.encode(charge));
  if (!valide) return null;

  const octets = depuisBase64Url(charge);
  if (!octets) return null;
  let brut: unknown;
  try {
    brut = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(octets));
  } catch {
    return null;
  }
  return contenuValide(brut) ? brut : null;
}

function contenuValide(brut: unknown): brut is ContenuSession {
  if (typeof brut !== "object" || brut === null) return false;
  const c = brut as Record<string, unknown>;
  return (
    typeof c.id === "string" &&
    c.id.length > 0 &&
    typeof c.nomComplet === "string" &&
    c.nomComplet.length > 0 &&
    typeof c.role === "string" &&
    (ROLES as readonly string[]).includes(c.role) &&
    typeof c.exp === "number" &&
    c.exp > Math.floor(Date.now() / 1000)
  );
}

/** Compare deux chaînes sans fuite de durée : on compare leurs HMAC, de longueur fixe. */
async function egalEnTempsConstant(a: string, b: string): Promise<boolean> {
  const k = await cle();
  const [ha, hb] = await Promise.all([
    crypto.subtle.sign("HMAC", k, encodeur.encode(a)),
    crypto.subtle.sign("HMAC", k, encodeur.encode(b)),
  ]);
  const va = new Uint8Array(ha);
  const vb = new Uint8Array(hb);
  let difference = 0;
  for (let i = 0; i < va.length; i++) difference |= va[i] ^ vb[i];
  return difference === 0;
}

/* ------------------------------------------------------------------ */
/* base64url (standard Web, sans Buffer)                               */
/* ------------------------------------------------------------------ */

function versBase64Url(octets: Uint8Array): string {
  let binaire = "";
  for (const o of octets) binaire += String.fromCharCode(o);
  return btoa(binaire).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function depuisBase64Url(texte: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(texte)) return null;
  try {
    const binaire = atob(texte.replace(/-/g, "+").replace(/_/g, "/"));
    const octets = new Uint8Array(binaire.length);
    for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
    return octets;
  } catch {
    return null;
  }
}

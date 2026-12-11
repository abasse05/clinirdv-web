import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ROUTE_ACCES_REFUSE, ROUTE_NOUVEAU_MOT_DE_PASSE, cheminConnexion } from "@/lib/navigation";
import { ROLES, type Role, type SessionUtilisateur } from "@/lib/types";
import { modeDemoActif } from "./comptes-demo";
import { etatSessionCompte, verifierIdentifiants } from "./demo/comptes";
import { maintenantServeur } from "./horloge";

/*
 * Session de l'utilisateur, côté serveur uniquement.
 *
 * Interface publique (stable) : ouvrirSession, renouvelerSession, lireSession, lireEtatSession, lireEtatCookie,
 * fermerSession, exigerSession, exigerRole.
 * Phase démo : un cookie httpOnly `clinirdv_session` contenant { id, nomComplet, role, exp, gen, mdp? }
 * signé en HMAC-SHA256 (Web Crypto) avec SESSION_SECRET.
 * - `gen` : génération de session du compte (lib/server/demo/comptes.ts). Une réinitialisation, une désactivation,
 *   un changement de rôle ou de mot de passe l'incrémente : un cookie d'une génération antérieure est refusé
 *   (révocation), comme l'API révoquera les jetons de rafraîchissement.
 * - `mdp` : mot de passe temporaire à changer. Seul le proxy s'y fie (redirection optimiste) ; les layouts
 *   et les routes relisent l'état du compte.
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

type ContenuSession = SessionUtilisateur & { exp: number; gen: number; mdp?: true };

/** État de la session : `perimee` si un cookie est présent mais refusé ; `motDePasseAChanger` si temporaire. */
export type EtatSession = { session: SessionUtilisateur | null; perimee: boolean; motDePasseAChanger: boolean };

/* ------------------------------------------------------------------ */
/* Interface publique                                                  */
/* ------------------------------------------------------------------ */

/**
 * Vérifie les identifiants et pose la session (route handler ou Server Function uniquement).
 * Renvoie `null` si les identifiants sont refusés, sans préciser pourquoi.
 */
export async function ouvrirSession(
  email: string,
  motDePasse: string,
): Promise<(SessionUtilisateur & { doitChangerMotDePasse: boolean }) | null> {
  // Tant que l'API n'est pas branchée, seule la démo explicite permet de se connecter.
  if (!modeDemoActif()) return null;

  const resultat = verifierIdentifiants(email, motDePasse, maintenantServeur());
  if (!resultat) return null;
  const { compte, generation } = resultat;
  const utilisateur: SessionUtilisateur = { id: compte.id, nomComplet: compte.nomComplet, role: compte.role };
  await poserCookie(utilisateur, generation, compte.doitChangerMotDePasse);
  return { ...utilisateur, doitChangerMotDePasse: compte.doitChangerMotDePasse };
}

/**
 * Remplace le cookie de la session courante après un changement de mot de passe (nouvelle génération,
 * plus de mot de passe à changer). Les autres sessions du compte sont révoquées.
 */
export async function renouvelerSession(utilisateur: SessionUtilisateur, generation: number): Promise<void> {
  await poserCookie(utilisateur, generation, false);
}

/**
 * Session courante (Server Component, route handler).
 * `null` si le cookie est absent, falsifié, mal formé, expiré ou révoqué.
 */
export async function lireSession(): Promise<SessionUtilisateur | null> {
  return (await lireEtatSession()).session;
}

/**
 * Lecture du cookie seul, sans revérifier le compte : pour le proxy (vérifications optimistes).
 * `perimee` : un cookie de session est présent mais refusé (expiré, falsifié ou mal formé) ;
 * faux si l'utilisateur n'a simplement pas de cookie.
 */
export async function lireEtatCookie(): Promise<EtatSession> {
  const valeur = (await cookies()).get(NOM_COOKIE)?.value;
  if (!valeur) return { session: null, perimee: false, motDePasseAChanger: false };
  const contenu = await verifier(valeur);
  if (!contenu) return { session: null, perimee: true, motDePasseAChanger: false };
  return { session: { id: contenu.id, nomComplet: contenu.nomComplet, role: contenu.role }, perimee: false, motDePasseAChanger: contenu.mdp === true };
}

/**
 * Session courante, revérifiée (layouts, pages, routes /api) : en démo, le compte doit exister, être actif
 * et avoir la même génération que le cookie (sinon session révoquée : `perimee`). Le nom, le rôle et
 * « mot de passe à changer » viennent alors du compte.
 */
export async function lireEtatSession(): Promise<EtatSession> {
  const etat = await lireEtatCookie();
  if (!etat.session || !modeDemoActif()) return etat;
  const valeur = (await cookies()).get(NOM_COOKIE)?.value;
  const contenu = valeur ? await verifier(valeur) : null;
  const compte = etatSessionCompte(etat.session.id);
  if (!contenu || !compte || !compte.actif || compte.generation !== contenu.gen) {
    return { session: null, perimee: true, motDePasseAChanger: false };
  }
  return {
    session: { id: etat.session.id, nomComplet: compte.nomComplet, role: compte.role },
    perimee: false,
    motDePasseAChanger: compte.doitChangerMotDePasse,
  };
}

/** Supprime la session (route handler ou Server Function uniquement). */
export async function fermerSession(): Promise<void> {
  (await cookies()).delete({ name: NOM_COOKIE, path: "/", httpOnly: true, secure: true, sameSite: "lax" });
}

/**
 * Garde des pages et layouts connectés : redirige vers /connexion sans session (avec `expiree=1` si le cookie
 * est périmé ou révoqué), vers le choix du mot de passe si un mot de passe temporaire reste à changer.
 */
export async function exigerSession(): Promise<SessionUtilisateur> {
  const { session, perimee, motDePasseAChanger } = await lireEtatSession();
  if (!session) redirect(cheminConnexion(null, perimee));
  if (motDePasseAChanger) redirect(ROUTE_NOUVEAU_MOT_DE_PASSE);
  return session;
}

/**
 * Garde pour les pages et layouts : comme `exigerSession`, puis /acces-refuse si le rôle n'est pas autorisé.
 * Pour un route handler, utiliser `protegerRoute`.
 */
export async function exigerRole(roles: readonly Role[]): Promise<SessionUtilisateur> {
  const session = await exigerSession();
  if (!roles.includes(session.role)) redirect(ROUTE_ACCES_REFUSE);
  return session;
}

async function poserCookie(utilisateur: SessionUtilisateur, generation: number, motDePasseAChanger: boolean): Promise<void> {
  const contenu: ContenuSession = {
    ...utilisateur,
    exp: Math.floor(Date.now() / 1000) + DUREE_SECONDES,
    gen: generation,
    ...(motDePasseAChanger ? { mdp: true as const } : {}),
  };
  (await cookies()).set(NOM_COOKIE, await signer(contenu), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: DUREE_SECONDES + MARGE_COOKIE_SECONDES,
  });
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
    c.exp > Math.floor(Date.now() / 1000) &&
    typeof c.gen === "number" &&
    Number.isInteger(c.gen) &&
    (c.mdp === undefined || c.mdp === true)
  );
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

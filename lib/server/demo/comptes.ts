import "server-only";
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import { DUREE_MOT_DE_PASSE_TEMPORAIRE_HEURES, genererMotDePasseTemporaire, normaliserEmail } from "@/lib/comptes";
import { COMPTES } from "@/lib/demo";
import type { Compte, Role } from "@/lib/types";
import { COMPTE_TEMPORAIRE_DEMO, MOT_DE_PASSE_DEMO } from "../comptes-demo";
import { rattacherFiche } from "./magasin";

/*
 * Comptes de démonstration en mémoire, côté serveur uniquement (AUTH_MODE=demo).
 * Disparaît au branchement de l'API .NET, qui gère comptes, empreintes et jetons (docs/api/regles-comptes.md).
 *
 * - Initialisé depuis `COMPTES` (lib/demo.ts, sans mot de passe) ; rangé sur globalThis, remis à zéro au redémarrage.
 * - Mots de passe : seulement leur empreinte scrypt salée. Le mot de passe temporaire n'est renvoyé qu'une fois,
 *   par `creerCompte` ou `reinitialiserMotDePasse`, et n'est jamais relu.
 * - `generation` : numéro de session du compte, recopié dans le cookie. La réinitialisation, la désactivation,
 *   le changement de rôle et le changement de mot de passe l'incrémentent : les sessions ouvertes avant
 *   sont refusées (révocation, lib/server/session.ts).
 */

type CompteStocke = Compte & {
  empreinte: string;
  sel: string;
  /** Instant ISO d'expiration du mot de passe temporaire, `null` pour un mot de passe choisi. */
  temporaireExpireLe: string | null;
  generation: number;
};

/** Coût scrypt réduit : c'est une démonstration (l'API utilisera PBKDF2 ou Argon2id). */
const SCRYPT = { N: 4096, r: 8, p: 1 } as const;
const LONGUEUR_EMPREINTE = 32;

const CLE = Symbol.for("clinirdv.comptes-demo");
type AvecComptes = typeof globalThis & { [CLE]?: CompteStocke[] };

function empreinte(motDePasse: string, sel: string): string {
  return scryptSync(motDePasse.normalize("NFC"), sel, LONGUEUR_EMPREINTE, SCRYPT).toString("base64");
}

function avecMotDePasse(motDePasse: string): Pick<CompteStocke, "empreinte" | "sel"> {
  const sel = randomBytes(16).toString("base64");
  return { sel, empreinte: empreinte(motDePasse, sel) };
}

function motDePasseCorrect(compte: Pick<CompteStocke, "empreinte" | "sel">, motDePasse: string): boolean {
  const a = Buffer.from(empreinte(motDePasse, compte.sel), "base64");
  const b = Buffer.from(compte.empreinte, "base64");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Empreinte calculée pour un compte inconnu : durée de réponse homogène (aucun indice sur l'existence). */
const FANTOME = { sel: "fantome", empreinte: "" };

function comptes(): CompteStocke[] {
  const g = globalThis as AvecComptes;
  if (!g[CLE]) {
    const expiration = new Date(Date.now() + DUREE_MOT_DE_PASSE_TEMPORAIRE_HEURES * 3_600_000).toISOString();
    g[CLE] = structuredClone(COMPTES).map((c) => {
      const temporaire = c.id === COMPTE_TEMPORAIRE_DEMO.id;
      return {
        ...c,
        ...avecMotDePasse(temporaire ? COMPTE_TEMPORAIRE_DEMO.motDePasse : MOT_DE_PASSE_DEMO),
        doitChangerMotDePasse: temporaire,
        temporaireExpireLe: temporaire ? expiration : null,
        generation: 1,
      };
    });
  }
  return g[CLE];
}

/** Vue publique : jamais d'empreinte, de sel, d'expiration ni de génération. */
function publique(c: CompteStocke): Compte {
  return structuredClone({
    id: c.id,
    nomComplet: c.nomComplet,
    email: c.email,
    role: c.role,
    actif: c.actif,
    derniereConnexion: c.derniereConnexion ?? null,
    desactiveLe: c.desactiveLe ?? null,
    medecinId: c.medecinId ?? null,
    doitChangerMotDePasse: c.doitChangerMotDePasse,
    version: c.version,
  });
}

function nouvelleVersion(): string {
  return randomBytes(8).toString("base64");
}

function nouveauTemporaire(maintenantReel: number): { motDePasse: string; champs: Pick<CompteStocke, "empreinte" | "sel" | "temporaireExpireLe" | "doitChangerMotDePasse"> } {
  const motDePasse = genererMotDePasseTemporaire((n) => randomInt(n));
  return {
    motDePasse,
    champs: {
      ...avecMotDePasse(motDePasse),
      temporaireExpireLe: new Date(maintenantReel + DUREE_MOT_DE_PASSE_TEMPORAIRE_HEURES * 3_600_000).toISOString(),
      doitChangerMotDePasse: true,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Lectures                                                            */
/* ------------------------------------------------------------------ */

export function lireComptes(): Compte[] {
  return comptes().map(publique);
}

export function lireCompteParId(id: string): Compte | null {
  const c = comptes().find((x) => x.id === id);
  return c ? publique(c) : null;
}

/** Ce que la session doit revérifier à chaque requête : compte actif, génération, mot de passe à changer. */
export function etatSessionCompte(id: string): { actif: boolean; generation: number; doitChangerMotDePasse: boolean; role: Role; nomComplet: string } | null {
  const c = comptes().find((x) => x.id === id);
  return c ? { actif: c.actif, generation: c.generation, doitChangerMotDePasse: c.doitChangerMotDePasse, role: c.role, nomComplet: c.nomComplet } : null;
}

/* ------------------------------------------------------------------ */
/* Connexion et mot de passe                                           */
/* ------------------------------------------------------------------ */

/**
 * Identifiants de connexion. `null` pour un compte inconnu, un mauvais mot de passe, un compte désactivé
 * ou un mot de passe temporaire expiré, sans distinction. L'empreinte est calculée même si le compte n'existe pas.
 * Succès : dernière connexion mise à jour (`maintenant`, horloge de la démo).
 * `maintenantReel` : expiration du temporaire, à l'heure réelle (comme le blocage).
 */
export function verifierIdentifiants(email: string, motDePasse: string, maintenant: Date, maintenantReel = Date.now()): { compte: Compte; generation: number } | null {
  const c = comptes().find((x) => x.email === normaliserEmail(email));
  const correct = motDePasseCorrect(c ?? FANTOME, motDePasse);
  if (!c || !correct || !c.actif) return null;
  if (c.temporaireExpireLe && Date.parse(c.temporaireExpireLe) <= maintenantReel) return null;
  c.derniereConnexion = maintenant.toISOString();
  return { compte: publique(c), generation: c.generation };
}

export type ResultatChangementMotDePasse =
  | { ok: true; compte: Compte; generation: number }
  | { ok: false; raison: "introuvable" | "identique" | "actuel-requis" | "actuel-incorrect"; temporaire?: boolean };

/**
 * Nouveau mot de passe choisi par l'utilisateur (règles déjà vérifiées : lib/mot-de-passe.ts).
 * - Mot de passe temporaire à changer (première connexion) : `actuel` n'est pas demandé.
 * - Sinon (écran Compte) : `actuel` obligatoire et vérifié, avant toute autre règle.
 * Refusé s'il est identique au mot de passe actuel (`temporaire` indique lequel). Révoque les autres sessions
 * (génération + 1).
 */
export function changerMotDePasse(id: string, nouveau: string, { actuel }: { actuel?: string } = {}): ResultatChangementMotDePasse {
  const c = comptes().find((x) => x.id === id);
  if (!c || !c.actif) return { ok: false, raison: "introuvable" };
  const temporaire = c.doitChangerMotDePasse;
  if (!temporaire) {
    if (!actuel) return { ok: false, raison: "actuel-requis" };
    if (!motDePasseCorrect(c, actuel)) return { ok: false, raison: "actuel-incorrect" };
  }
  if (motDePasseCorrect(c, nouveau)) return { ok: false, raison: "identique", temporaire };
  Object.assign(c, avecMotDePasse(nouveau), { doitChangerMotDePasse: false, temporaireExpireLe: null, generation: c.generation + 1, version: nouvelleVersion() });
  return { ok: true, compte: publique(c), generation: c.generation };
}

/* ------------------------------------------------------------------ */
/* Administration                                                      */
/* ------------------------------------------------------------------ */

/** Nouveau compte (`u-<n>`) avec mot de passe temporaire, rattaché à sa fiche s'il est Médecin. */
export function creerCompte(
  donnees: { nomComplet: string; email: string; role: Role; medecinId: string | null },
  maintenantReel = Date.now(),
): { compte: Compte; motDePasseTemporaire: string } {
  const liste = comptes();
  const numero = liste.reduce((max, c) => Math.max(max, Number(/^u-(\d+)$/.exec(c.id)?.[1] ?? 0)), 100) + 1;
  const { motDePasse, champs } = nouveauTemporaire(maintenantReel);
  const compte: CompteStocke = {
    id: `u-${numero}`,
    nomComplet: donnees.nomComplet,
    email: normaliserEmail(donnees.email),
    role: donnees.role,
    actif: true,
    derniereConnexion: null,
    desactiveLe: null,
    medecinId: donnees.role === "Medecin" ? donnees.medecinId : null,
    version: nouvelleVersion(),
    generation: 1,
    ...champs,
  };
  liste.push(compte);
  if (compte.medecinId) rattacherFiche(compte.id, compte.medecinId);
  return { compte: publique(compte), motDePasseTemporaire: motDePasse };
}

export type ResultatModificationCompte = { ok: true; compte: Compte } | { ok: false; raison: "introuvable" | "version" };

/**
 * Change le rôle (et la fiche rattachée) ou le statut d'un compte, si la version correspond.
 * Protections déjà vérifiées par la route (lib/comptes.ts). Un changement de rôle ou une désactivation
 * révoque les sessions ; un compte qui n'est plus Médecin est détaché de sa fiche.
 */
export function modifierCompte(
  id: string,
  version: string,
  changement: { role: Role; medecinId: string | null } | { actif: boolean },
  maintenant: Date,
): ResultatModificationCompte {
  const c = comptes().find((x) => x.id === id);
  if (!c) return { ok: false, raison: "introuvable" };
  if (c.version !== version) return { ok: false, raison: "version" };
  if ("actif" in changement) {
    if (changement.actif !== c.actif) {
      c.actif = changement.actif;
      c.desactiveLe = changement.actif ? null : maintenant.toISOString();
      if (!changement.actif) c.generation += 1;
    }
  } else {
    const medecinId = changement.role === "Medecin" ? changement.medecinId : null;
    if (changement.role !== c.role) c.generation += 1;
    c.role = changement.role;
    c.medecinId = medecinId;
    rattacherFiche(c.id, medecinId);
  }
  c.version = nouvelleVersion();
  return { ok: true, compte: publique(c) };
}

/** Nouveau mot de passe temporaire, renvoyé une seule fois ; révoque les sessions du compte. */
export function reinitialiserMotDePasse(
  id: string,
  version: string,
  maintenantReel = Date.now(),
): { ok: true; compte: Compte; motDePasseTemporaire: string } | { ok: false; raison: "introuvable" | "version" } {
  const c = comptes().find((x) => x.id === id);
  if (!c) return { ok: false, raison: "introuvable" };
  if (c.version !== version) return { ok: false, raison: "version" };
  const { motDePasse, champs } = nouveauTemporaire(maintenantReel);
  Object.assign(c, champs, { generation: c.generation + 1, version: nouvelleVersion() });
  return { ok: true, compte: publique(c), motDePasseTemporaire: motDePasse };
}

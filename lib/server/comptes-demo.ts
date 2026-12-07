import "server-only";
import type { SessionUtilisateur } from "@/lib/types";

/**
 * Comptes de démonstration, acceptés uniquement si AUTH_MODE=demo (voir .env.example).
 * Mêmes identifiants que les sessions du kit (`lib/demo.ts`), redéclarés ici car le mot de passe
 * ne doit jamais se trouver dans `lib/demo.ts`, que lit aussi la vitrine /kit côté navigateur.
 * Le compte médecin `u-np` est rattaché à la fiche `m-np` par `Medecin.utilisateurId`.
 * Disparaît au branchement de l'API .NET.
 */
export const MOT_DE_PASSE_DEMO = "Palmiers2026!";

export const COMPTES_DEMO: readonly (SessionUtilisateur & { email: string })[] = [
  { id: "u-ya", nomComplet: "Yapi Adjoua", email: "secretariat@lespalmiers.ci", role: "Secretaire" },
  { id: "u-np", nomComplet: "Dr N’Guessan Paul", email: "n.paul@lespalmiers.ci", role: "Medecin" },
  { id: "u-ks", nomComplet: "Kouadio Serge", email: "s.kouadio@lespalmiers.ci", role: "Admin" },
];

/** Vrai seulement si le mode démo est activé explicitement. */
export function modeDemoActif(): boolean {
  return process.env.AUTH_MODE === "demo";
}

/* ------------------------------------------------------------------ */
/* Blocage après échecs répétés (simulation de la règle de l'API .NET) */
/* ------------------------------------------------------------------ */

const ECHECS_MAX = 5;
const FENETRE_MS = 15 * 60 * 1000;
const BLOCAGE_MS = 15 * 60 * 1000;
const ENTREES_MAX = 1000;

type Suivi = { echecs: number[]; bloqueJusqua: number };

/**
 * Compteur en mémoire, par e-mail normalisé, que le compte existe ou non (aucun indice sur
 * l'existence du compte). Propre à un processus et remis à zéro au redémarrage : c'est une
 * simulation pour tester l'écran, pas une protection réelle.
 */
const suivis = new Map<string, Suivi>();

function cleEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Secondes restantes de blocage pour cet e-mail, ou `null` s'il n'est pas bloqué. */
export function blocageDemo(email: string): number | null {
  const suivi = suivis.get(cleEmail(email));
  if (!suivi) return null;
  const restant = suivi.bloqueJusqua - Date.now();
  return restant > 0 ? Math.ceil(restant / 1000) : null;
}

/** Enregistre un échec ; au 5e échec en 15 minutes, bloque l'e-mail 15 minutes. */
export function echecDemo(email: string): void {
  const maintenant = Date.now();
  purger(maintenant);
  const cle = cleEmail(email);
  const suivi = suivis.get(cle) ?? { echecs: [], bloqueJusqua: 0 };
  suivi.echecs = [...suivi.echecs.filter((t) => maintenant - t < FENETRE_MS), maintenant];
  if (suivi.echecs.length >= ECHECS_MAX) {
    suivi.bloqueJusqua = maintenant + BLOCAGE_MS;
    suivi.echecs = [];
  }
  suivis.set(cle, suivi);
}

/** Connexion réussie : remet le compteur à zéro. */
export function succesDemo(email: string): void {
  suivis.delete(cleEmail(email));
}

/** Retire les entrées échues et plafonne la taille de la table. */
function purger(maintenant: number): void {
  for (const [cle, suivi] of suivis) {
    const actif = suivi.bloqueJusqua > maintenant || suivi.echecs.some((t) => maintenant - t < FENETRE_MS);
    if (!actif) suivis.delete(cle);
  }
  while (suivis.size >= ENTREES_MAX) {
    const plusAncienne = suivis.keys().next().value;
    if (plusAncienne === undefined) break;
    suivis.delete(plusAncienne);
  }
}

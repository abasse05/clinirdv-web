/*
 * Règles du nouveau mot de passe : 10 caractères minimum, une majuscule, un chiffre, différent du mot de passe actuel.
 * - Première connexion (mot de passe temporaire, planche E-Etats) : « différent du temporaire » ne se vérifie que sur
 *   le serveur (il connaît l'empreinte du temporaire ; le navigateur, non).
 * - Changement volontaire (écran Compte) : l'utilisateur saisit aussi son mot de passe actuel, donc « différent de
 *   l'actuel » se vérifie en direct ; le serveur contrôle le mot de passe actuel.
 * Règles côté API .NET : docs/api/regles-auth.md (§ 5). Tests : lib/mot-de-passe.test.ts.
 */

export const MOT_DE_PASSE_MIN = 10;
/** Comme à la connexion : le BFF refuse au-delà (400). */
export const MOT_DE_PASSE_MAX = 256;

export const REGLES_MOT_DE_PASSE = ["longueur", "majuscule", "chiffre", "different"] as const;
export type RegleMotDePasse = (typeof REGLES_MOT_DE_PASSE)[number];

export const REGLE_MOT_DE_PASSE_LIBELLES: Record<RegleMotDePasse, string> = {
  longueur: `${MOT_DE_PASSE_MIN} caractères minimum`,
  majuscule: "Une majuscule",
  chiffre: "Un chiffre",
  different: "Différent du temporaire",
};

/** Libellé de la règle `different` sur l'écran Compte (changement volontaire). */
export const REGLE_DIFFERENT_ACTUEL = "Différent de l’actuel";

export const MESSAGE_ACTUEL_REQUIS = "Saisissez votre mot de passe actuel.";
export const MESSAGE_ACTUEL_INCORRECT = "Mot de passe actuel incorrect.";

/**
 * Règles vérifiables dans le navigateur, en direct pendant la saisie.
 * `different` vaut `null` (inconnu) sans `actuel` (première connexion : seul le serveur le sait) ou tant que l'un
 * des deux champs est vide ; avec `actuel` (écran Compte), il compare les deux saisies.
 */
export function reglesMotDePasse(nouveau: string, { actuel }: { actuel?: string } = {}): Record<RegleMotDePasse, boolean | null> {
  return {
    longueur: [...nouveau].length >= MOT_DE_PASSE_MIN,
    majuscule: /\p{Lu}/u.test(nouveau),
    chiffre: /\p{Nd}/u.test(nouveau),
    different: actuel && nouveau ? nouveau !== actuel : null,
  };
}

/**
 * Message d'erreur du nouveau mot de passe, ou `null`. Ordre : vide, trop long, longueur, majuscule, chiffre,
 * identique au temporaire (`egalAuTemporaire`, calculé par le serveur), identique à l'actuel (`egalAActuel`).
 */
export function erreurMotDePasse(
  nouveau: string,
  { egalAuTemporaire = false, egalAActuel = false }: { egalAuTemporaire?: boolean; egalAActuel?: boolean } = {},
): string | null {
  if (!nouveau) return "Choisissez un mot de passe.";
  if (nouveau.length > MOT_DE_PASSE_MAX) return `${MOT_DE_PASSE_MAX} caractères au plus.`;
  const r = reglesMotDePasse(nouveau);
  if (!r.longueur) return `Le mot de passe doit contenir au moins ${MOT_DE_PASSE_MIN} caractères.`;
  if (!r.majuscule) return "Le mot de passe doit contenir au moins une majuscule.";
  if (!r.chiffre) return "Le mot de passe doit contenir au moins un chiffre.";
  if (egalAuTemporaire) return "Choisissez un mot de passe différent du mot de passe temporaire.";
  if (egalAActuel) return "Choisissez un mot de passe différent de l’actuel.";
  return null;
}

/** Mot de passe actuel saisi sur l'écran Compte : message d'erreur (vide, trop long), ou `null`. */
export function erreurMotDePasseActuel(actuel: string): string | null {
  if (!actuel) return MESSAGE_ACTUEL_REQUIS;
  if (actuel.length > MOT_DE_PASSE_MAX) return `${MOT_DE_PASSE_MAX} caractères au plus.`;
  return null;
}

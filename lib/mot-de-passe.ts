/*
 * Règles du nouveau mot de passe (changement obligatoire après un mot de passe temporaire, planche E-Etats) :
 * 10 caractères minimum, une majuscule, un chiffre, différent du mot de passe temporaire.
 * La dernière règle ne se vérifie que sur le serveur (il connaît l'empreinte du temporaire ; le navigateur, non).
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

/**
 * Règles vérifiables dans le navigateur, en direct pendant la saisie.
 * `different` vaut `null` : inconnu tant que le serveur n'a pas répondu.
 */
export function reglesMotDePasse(nouveau: string): Record<RegleMotDePasse, boolean | null> {
  return {
    longueur: [...nouveau].length >= MOT_DE_PASSE_MIN,
    majuscule: /\p{Lu}/u.test(nouveau),
    chiffre: /\p{Nd}/u.test(nouveau),
    different: null,
  };
}

/**
 * Message d'erreur du nouveau mot de passe, ou `null`. Ordre : vide, trop long, longueur, majuscule, chiffre,
 * identique au temporaire (`egalAuTemporaire`, calculé par le serveur).
 */
export function erreurMotDePasse(nouveau: string, { egalAuTemporaire = false }: { egalAuTemporaire?: boolean } = {}): string | null {
  if (!nouveau) return "Choisissez un mot de passe.";
  if (nouveau.length > MOT_DE_PASSE_MAX) return `${MOT_DE_PASSE_MAX} caractères au plus.`;
  const r = reglesMotDePasse(nouveau);
  if (!r.longueur) return `Le mot de passe doit contenir au moins ${MOT_DE_PASSE_MIN} caractères.`;
  if (!r.majuscule) return "Le mot de passe doit contenir au moins une majuscule.";
  if (!r.chiffre) return "Le mot de passe doit contenir au moins un chiffre.";
  if (egalAuTemporaire) return "Choisissez un mot de passe différent du mot de passe temporaire.";
  return null;
}

import "server-only";
import { MESSAGES_PROTECTION, type ErreursCompte } from "@/lib/comptes";
import { TYPES_PROBLEME, type ChangementChamp, type Compte, type RaisonProtectionCompte, type SessionUtilisateur } from "@/lib/types";
import { ajouterAudit } from "./demo/magasin";
import { probleme } from "./http";

/*
 * Socle commun des routes /api/comptes : réponses d'erreur propres aux comptes, journal (jamais de mot de passe).
 * Règles côté API .NET : docs/api/regles-comptes.md.
 */

export const COMPTE_MODIFIE = "Ce compte vient d’être modifié sur un autre poste.";

const CHAMP_COMPTE_LIBELLES: Record<keyof ErreursCompte, string> = {
  nomComplet: "nom et prénoms",
  email: "adresse e-mail",
  role: "rôle",
  medecinId: "fiche médecin",
};

export function compteIntrouvable(): Response {
  return probleme(404, "Compte introuvable", "Ce compte n’existe pas.");
}

/** 400 avec un message par champ (`errors`). */
export function saisieCompteInvalide(erreurs: ErreursCompte): Response {
  const errors = Object.fromEntries(Object.entries(erreurs).map(([champ, message]) => [champ, [message]]));
  const champs = Object.keys(erreurs)
    .map((c) => CHAMP_COMPTE_LIBELLES[c as keyof ErreursCompte])
    .join(", ");
  return probleme(400, "Saisie invalide", `Vérifiez : ${champs}.`, undefined, "about:blank", { errors });
}

/** 409 `email-pris` : adresse déjà utilisée (sans tenir compte de la casse), avec l'erreur sur le champ. */
export function emailDejaPris(): Response {
  const message = "Cette adresse e-mail est déjà utilisée par un autre compte.";
  return probleme(409, "Adresse déjà utilisée", message, undefined, TYPES_PROBLEME.emailPris, { errors: { email: [message] } });
}

/** 409 `compte-protege` avec sa raison stable et la phrase prête à afficher. */
export function compteProtege(raison: RaisonProtectionCompte): Response {
  return probleme(409, "Action impossible", MESSAGES_PROTECTION[raison], undefined, TYPES_PROBLEME.compteProtege, { raison });
}

/** 409 rattachement impossible (fiche déjà prise, inexistante) : erreur sur le champ `medecinId`. */
export function rattachementImpossible(message: string): Response {
  return probleme(409, "Rattachement impossible", message, undefined, TYPES_PROBLEME.etatIncompatible, { errors: { medecinId: [message] } });
}

/**
 * Démo : entrée du journal pour une action sur un compte (type « Compte », entité Utilisateur = e-mail).
 * Aucun mot de passe, temporaire ou non, n'est jamais inscrit.
 */
export function journaliserCompte(
  session: SessionUtilisateur,
  maintenant: Date,
  compte: Pick<Compte, "id" | "email">,
  action: string,
  changements: ChangementChamp[] = [],
): void {
  ajouterAudit({
    date: maintenant.toISOString(),
    utilisateur: { id: session.id, nomComplet: session.nomComplet, role: session.role },
    type: "Compte",
    action,
    entite: { type: "Utilisateur", id: compte.id, libelle: compte.email },
    ...(changements.length ? { changements } : {}),
  });
}

import "server-only";
import { libelleAuditPatient } from "@/lib/patients";
import {
  CHAMP_PATIENT_LIBELLES,
  MOTIF_DOUBLON_LIBELLES,
  TYPES_PROBLEME,
  type ChangementChamp,
  type DoublonPatient,
  type Patient,
  type Role,
  type SessionUtilisateur,
  type TypeAudit,
} from "@/lib/types";
import type { ErreursPatient } from "@/lib/patients";
import { ajouterAudit } from "./demo/magasin";
import { probleme } from "./http";

/*
 * Socle commun des routes /api/patients : rôles, réponses d'erreur propres aux dossiers patients, journal.
 * Règles côté API .NET : docs/api/regles-patients.md.
 */

/** Création et modification d'un dossier : Secrétaire et Admin. Le médecin consulte seulement. */
export const ROLES_EDITION_PATIENT: readonly Role[] = ["Secretaire", "Admin"];

export function patientIntrouvable(): Response {
  return probleme(404, "Patient introuvable", "Ce patient n’existe pas.");
}

/** 400 avec un message par champ (`errors`), au format ProblemDetails. */
export function saisieInvalide(erreurs: ErreursPatient): Response {
  const errors = Object.fromEntries(Object.entries(erreurs).map(([champ, message]) => [champ, [message]]));
  const champs = Object.keys(erreurs)
    .map((c) => CHAMP_PATIENT_LIBELLES[c as keyof typeof CHAMP_PATIENT_LIBELLES].toLowerCase())
    .join(", ");
  return probleme(400, "Saisie invalide", `Vérifiez : ${champs}.`, undefined, "about:blank", { errors });
}

/**
 * 409 `doublon-possible` : des patients existants ressemblent à la saisie. Le corps porte `doublons`
 * (identité et motifs, sans adresse) ; la requête peut être renvoyée avec `doublonsConfirmes`.
 */
export function doublonPossible(doublons: DoublonPatient[]): Response {
  const detail =
    doublons.length > 1
      ? `${doublons.length} patients existants ressemblent à ce dossier. Vérifiez avant d’enregistrer.`
      : "Un patient existant ressemble à ce dossier. Vérifiez avant d’enregistrer.";
  return probleme(409, "Doublon possible", detail, undefined, TYPES_PROBLEME.doublonPossible, { doublons });
}

/** Ligne du journal qui inscrit les doublons signalés puis acceptés par l'utilisateur. */
function changementDoublons(doublons: DoublonPatient[]): ChangementChamp[] {
  if (doublons.length === 0) return [];
  const apres = doublons.map((d) => `${d.numeroDossier} (${d.motifs.map((m) => MOTIF_DOUBLON_LIBELLES[m]).join(", ")})`).join(" ; ");
  return [{ champ: "doublonsConfirmes", libelle: "Doublon possible confirmé", avant: null, apres }];
}

/**
 * Démo : entrée du journal pour une création ou une modification de dossier.
 * Un doublon possible accepté (« Créer quand même », « Enregistrer quand même ») est inscrit dans l'action
 * et dans une ligne « Doublon possible confirmé » (numéros de dossier et motifs).
 */
export function journaliserPatient(
  session: SessionUtilisateur,
  maintenant: Date,
  patient: Pick<Patient, "id" | "nom" | "prenoms" | "numeroDossier">,
  type: Extract<TypeAudit, "Creation" | "Modification">,
  changements: ChangementChamp[],
  champsInchanges: { libelle: string; valeur: string | null }[],
  doublons: DoublonPatient[],
): void {
  const action = `${type === "Creation" ? "Création" : "Modification"} de patient${doublons.length ? " malgré un doublon possible" : ""}`;
  ajouterAudit({
    date: maintenant.toISOString(),
    utilisateur: { id: session.id, nomComplet: session.nomComplet, role: session.role },
    type,
    action,
    entite: { type: "Patient", id: patient.id, libelle: libelleAuditPatient(patient) },
    changements: [...changements, ...changementDoublons(doublons)],
    ...(champsInchanges.length ? { champsInchanges } : {}),
  });
}

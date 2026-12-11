import "server-only";
import { formatHeure, formatJourCourt, formatCompte, nomPatient } from "@/lib/format";
import { CHAMP_MEDECIN_LIBELLES, libelleAuditMedecin, type ErreursMedecin } from "@/lib/medecins";
import { TYPES_PROBLEME, type ChangementChamp, type Medecin, type RdvAReprogrammer, type SessionUtilisateur } from "@/lib/types";
import { ajouterAudit } from "./demo/magasin";
import { probleme } from "./http";

/*
 * Socle commun des routes /api/medecins : réponses d'erreur propres aux fiches médecins, journal.
 * Règles côté API .NET : docs/api/regles-medecins.md.
 */

export const MEDECIN_MODIFIE = "Cette fiche vient d’être modifiée sur un autre poste.";

export function medecinIntrouvable(): Response {
  return probleme(404, "Médecin introuvable", "Cette fiche médecin n’existe pas.");
}

/** 400 avec un message par champ (`errors`), au format ProblemDetails. */
export function saisieMedecinInvalide(erreurs: ErreursMedecin): Response {
  const errors = Object.fromEntries(Object.entries(erreurs).map(([champ, message]) => [champ, [message]]));
  const champs = Object.keys(erreurs)
    .map((c) => CHAMP_MEDECIN_LIBELLES[c as keyof typeof CHAMP_MEDECIN_LIBELLES].toLowerCase())
    .join(", ");
  return probleme(400, "Saisie invalide", `Vérifiez : ${champs}.`, undefined, "about:blank", { errors });
}

/**
 * 409 `rdv-a-reprogrammer` : la modification laisserait des RDV planifiés à venir hors des horaires (ou le médecin
 * inactif). Rien n'est enregistré ni annulé ; la requête peut être renvoyée avec `rdvConfirmes` (leurs identifiants).
 */
export function rdvAReprogrammerProbleme(rendezVous: RdvAReprogrammer[], desactivation: boolean): Response {
  const n = formatCompte(rendezVous.length, "rendez-vous planifié", "rendez-vous planifiés");
  const detail = desactivation
    ? `${n} à venir avec ce médecin. Aucun ne sera annulé : confirmez pour les signaler « à reprogrammer ».`
    : `${n} à venir ${rendezVous.length > 1 ? "sortent" : "sort"} des nouveaux horaires. Aucun ne sera annulé : confirmez pour les signaler « à reprogrammer ».`;
  return probleme(409, "Rendez-vous à reprogrammer", detail, undefined, TYPES_PROBLEME.rdvAReprogrammer, { rendezVous });
}

/** « mar. 8 déc. 16h30 · Kouassi Aya » : RDV dans une ligne du journal. */
function libelleRdv(r: RdvAReprogrammer): string {
  return `${formatJourCourt(r.debut)} ${formatHeure(r.debut)} · ${nomPatient(r.patient)}`;
}

/**
 * Démo : entrée du journal pour une création ou une modification de fiche médecin.
 * Une confirmation de RDV à reprogrammer est inscrite dans l'action et dans une ligne qui liste les RDV.
 */
export function journaliserMedecin(
  session: SessionUtilisateur,
  maintenant: Date,
  medecin: Pick<Medecin, "id" | "nom" | "prenoms" | "specialite">,
  type: "Creation" | "Modification",
  changements: ChangementChamp[],
  champsInchanges: { libelle: string; valeur: string | null }[],
  aReprogrammer: RdvAReprogrammer[] = [],
): void {
  const base = type === "Creation" ? "Création de fiche médecin" : "Modification de fiche médecin";
  const action = aReprogrammer.length ? `${base} · ${formatCompte(aReprogrammer.length, "RDV à reprogrammer", "RDV à reprogrammer")} (confirmé)` : base;
  const ligne: ChangementChamp[] = aReprogrammer.length
    ? [{ champ: "rdvAReprogrammer", libelle: "RDV à reprogrammer (confirmé)", avant: null, apres: aReprogrammer.map(libelleRdv).join(" ; ") }]
    : [];
  ajouterAudit({
    date: maintenant.toISOString(),
    utilisateur: { id: session.id, nomComplet: session.nomComplet, role: session.role },
    type,
    action,
    entite: { type: "Medecin", id: medecin.id, libelle: libelleAuditMedecin(medecin) },
    changements: [...changements, ...ligne],
    ...(champsInchanges.length ? { champsInchanges } : {}),
  });
}

import "server-only";
import { AUDIT_DEMO, MEDECINS, PATIENTS, RDV_DEMO } from "@/lib/demo";
import { jourIso } from "@/lib/horloge";
import type { AuditEntry, Medecin, Patient, RendezVous } from "@/lib/types";

/*
 * Magasin de démonstration en mémoire, côté serveur uniquement.
 * Sert les routes BFF /api/... quand AUTH_MODE=demo ; disparaît au branchement de l'API .NET.
 *
 * - Initialisé à partir de lib/demo.ts (copie profonde : les données sources restent intactes).
 * - Rangé sur globalThis : il survit au rechargement à chaud en développement.
 * - Propre au processus et remis à zéro au redémarrage du serveur.
 * - Modifiable (actions des écrans à venir) : contrôle du jeton de concurrence `version`,
 *   comme le fera l'API (409), et inscription au journal d'audit.
 */

type EtatMagasin = {
  medecins: Medecin[];
  patients: Patient[];
  rendezVous: RendezVous[];
  audit: AuditEntry[];
};

const CLE = Symbol.for("clinirdv.magasin-demo");
type AvecMagasin = typeof globalThis & { [CLE]?: EtatMagasin };

function etat(): EtatMagasin {
  const g = globalThis as AvecMagasin;
  g[CLE] ??= structuredClone({ medecins: MEDECINS, patients: PATIENTS, rendezVous: RDV_DEMO, audit: AUDIT_DEMO });
  return g[CLE];
}

/* ------------------------------------------------------------------ */
/* Lectures (copies : un appelant ne modifie jamais le magasin)        */
/* ------------------------------------------------------------------ */

export function lireMedecins(): Medecin[] {
  return structuredClone(etat().medecins);
}

export function lirePatients(): Patient[] {
  return structuredClone(etat().patients);
}

/** RDV dont le début tombe entre `du` et `au` inclus (jours ISO, fuseau d'Abidjan), triés par début. */
export function lireRendezVous({ du, au, medecinId }: { du: string; au: string; medecinId?: string | null }): RendezVous[] {
  const liste = etat().rendezVous.filter((r) => {
    const jour = jourIso(new Date(r.debut));
    return jour >= du && jour <= au && (!medecinId || r.medecin.id === medecinId);
  });
  return structuredClone(liste).sort((a, b) => a.debut.localeCompare(b.debut) || a.id.localeCompare(b.id));
}

/** Un RDV par son identifiant, ou `null`. */
export function lireRendezVousParId(id: string): RendezVous | null {
  const rdv = etat().rendezVous.find((r) => r.id === id);
  return rdv ? structuredClone(rdv) : null;
}

/**
 * Journal, du plus récent au plus ancien. À date égale (horloge figée de la démo), la dernière
 * entrée ajoutée passe devant : la liste est inversée avant un tri stable.
 */
export function lireAudit(): AuditEntry[] {
  return structuredClone(etat().audit)
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date));
}

/* ------------------------------------------------------------------ */
/* Modifications                                                       */
/* ------------------------------------------------------------------ */

export type ResultatModification = { ok: true; rdv: RendezVous } | { ok: false; raison: "introuvable" | "version" };

/**
 * Modifie un RDV si `version` correspond encore à la version stockée (sinon `version` → 409),
 * puis lui attribue une nouvelle version.
 */
export function modifierRendezVous(
  id: string,
  version: string,
  patch: Partial<Omit<RendezVous, "id" | "version" | "patient" | "medecin">>,
): ResultatModification {
  const liste = etat().rendezVous;
  const index = liste.findIndex((r) => r.id === id);
  if (index === -1) return { ok: false, raison: "introuvable" };
  if (liste[index].version !== version) return { ok: false, raison: "version" };
  liste[index] = { ...liste[index], ...patch, version: nouvelleVersion() };
  return { ok: true, rdv: structuredClone(liste[index]) };
}

/** Inscrit une entrée au journal (ajout seul) et renvoie l'entrée complète. */
export function ajouterAudit(entree: Omit<AuditEntry, "id" | "reference">): AuditEntry {
  const journal = etat().audit;
  const numero = journal.length + 1;
  const complete: AuditEntry = {
    ...structuredClone(entree),
    id: `a-d${numero}`,
    reference: `AUD-${entree.date.slice(0, 10).replaceAll("-", "")}-D${String(numero).padStart(3, "0")}`,
  };
  journal.push(complete);
  return structuredClone(complete);
}

/** Jeton de concurrence opaque, comme un rowversion encodé en base64. */
function nouvelleVersion(): string {
  const octets = crypto.getRandomValues(new Uint8Array(8));
  return btoa(String.fromCharCode(...octets));
}

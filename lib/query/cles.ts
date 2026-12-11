import type { DemandeJournal } from "@/lib/services/audit";
import type { FiltrePatients } from "@/lib/services/patients";
import type { FiltreRendezVous } from "@/lib/services/rendez-vous";
import type { DemandeActivite } from "@/lib/services/statistiques";

/*
 * Clés de requête TanStack Query, centralisées : un écran ne compose jamais une clé à la main.
 * Chaque domaine expose une racine (`tout`) pour invalider en bloc après une modification,
 * par exemple `queryClient.invalidateQueries({ queryKey: cles.rendezVous.tout })`.
 */
export const cles = {
  rendezVous: {
    tout: ["rendez-vous"] as const,
    /** Toutes les listes (RendezVous[]), quel que soit le filtre : cible des mises à jour optimistes. */
    listes: ["rendez-vous", "liste"] as const,
    liste: ({ du, au, medecinId }: FiltreRendezVous) => ["rendez-vous", "liste", { du, au, medecinId: medecinId ?? null }] as const,
    /** Un RDV par son identifiant (reprogrammation). */
    fiche: (id: string) => ["rendez-vous", "fiche", id] as const,
  },
  patients: {
    tout: ["patients"] as const,
    liste: ({ q, page, taille }: FiltrePatients) => ["patients", "liste", { q, page, taille }] as const,
    fiche: (id: string) => ["patients", "fiche", id] as const,
    historique: (id: string) => ["patients", "historique", id] as const,
  },
  medecins: {
    tout: ["medecins"] as const,
    liste: () => ["medecins", "liste"] as const,
    fiche: (id: string) => ["medecins", "fiche", id] as const,
    aReprogrammer: (id: string) => ["medecins", "a-reprogrammer", id] as const,
  },
  comptes: {
    tout: ["comptes"] as const,
    liste: () => ["comptes", "liste"] as const,
  },
  statistiques: {
    tout: ["statistiques"] as const,
    activite: ({ periode, date }: DemandeActivite) => ["statistiques", "activite", { periode, date }] as const,
  },
  /** Compte connecté (écran Compte) : vidé avec tout le cache à la déconnexion. */
  monCompte: ["mon-compte"] as const,
  audit: {
    tout: ["audit"] as const,
    dernieres: (taille: number) => ["audit", "dernieres", taille] as const,
    liste: ({ utilisateur, type, du, au, page, taille }: DemandeJournal) => ["audit", "liste", { utilisateur, type, du, au, page, taille }] as const,
    entree: (id: string) => ["audit", "entree", id] as const,
  },
};

import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { dernieresActions, lireEntreeAudit, listerAudit, type DemandeJournal } from "@/lib/services/audit";
import { monCompte } from "@/lib/services/auth";
import { listerComptes } from "@/lib/services/comptes";
import { lireMedecin, listerMedecins, rdvAReprogrammer } from "@/lib/services/medecins";
import { historiquePatient, lirePatient, listerPatients, type FiltrePatients } from "@/lib/services/patients";
import { lireRendezVous, listerRendezVous, type FiltreRendezVous } from "@/lib/services/rendez-vous";
import { statistiquesActivite, type DemandeActivite } from "@/lib/services/statistiques";
import { cles } from "./cles";

/*
 * Requêtes prêtes à l'emploi (clé + service), partagées par tous les écrans :
 *   const { data, error, isPending } = useQuery(requetes.rendezVous({ du: jour, au: jour }));
 */
export const requetes = {
  rendezVous: (filtre: FiltreRendezVous) =>
    queryOptions({ queryKey: cles.rendezVous.liste(filtre), queryFn: () => listerRendezVous(filtre) }),

  rendezVousParId: (id: string) => queryOptions({ queryKey: cles.rendezVous.fiche(id), queryFn: () => lireRendezVous(id) }),

  /** Recherche instantanée : la page précédente reste affichée pendant la frappe (pas de squelette à chaque lettre). */
  patients: (filtre: FiltrePatients) =>
    queryOptions({ queryKey: cles.patients.liste(filtre), queryFn: () => listerPatients(filtre), placeholderData: keepPreviousData }),

  patient: (id: string) => queryOptions({ queryKey: cles.patients.fiche(id), queryFn: () => lirePatient(id) }),

  historiquePatient: (id: string) => queryOptions({ queryKey: cles.patients.historique(id), queryFn: () => historiquePatient(id) }),

  medecins: () => queryOptions({ queryKey: cles.medecins.liste(), queryFn: listerMedecins, staleTime: 5 * 60_000 }),

  medecin: (id: string) => queryOptions({ queryKey: cles.medecins.fiche(id), queryFn: () => lireMedecin(id) }),

  /** Recalculé à chaque lecture (RDV reprogrammés, annulés) : pas de cache long. */
  rdvAReprogrammer: (id: string) => queryOptions({ queryKey: cles.medecins.aReprogrammer(id), queryFn: () => rdvAReprogrammer(id), staleTime: 0 }),

  comptes: () => queryOptions({ queryKey: cles.comptes.liste(), queryFn: listerComptes }),

  /** Nom, e-mail et rôle du compte connecté : changent rarement. */
  monCompte: () => queryOptions({ queryKey: cles.monCompte, queryFn: monCompte, staleTime: 5 * 60_000 }),

  activite: (demande: DemandeActivite) =>
    queryOptions({ queryKey: cles.statistiques.activite(demande), queryFn: () => statistiquesActivite(demande) }),

  dernieresActions: (taille: number) =>
    queryOptions({ queryKey: cles.audit.dernieres(taille), queryFn: () => dernieresActions(taille) }),

  /** Journal filtré : la page précédente reste affichée pendant un changement de filtre ou de page. */
  journal: (demande: DemandeJournal) =>
    queryOptions({ queryKey: cles.audit.liste(demande), queryFn: () => listerAudit(demande), placeholderData: keepPreviousData }),

  /** Une entrée en ajout seul ne change jamais : pas d'actualisation. */
  entreeAudit: (id: string) => queryOptions({ queryKey: cles.audit.entree(id), queryFn: () => lireEntreeAudit(id), staleTime: Infinity }),
};

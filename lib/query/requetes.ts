import { queryOptions } from "@tanstack/react-query";
import { dernieresActions } from "@/lib/services/audit";
import { listerMedecins } from "@/lib/services/medecins";
import { historiquePatient } from "@/lib/services/patients";
import { listerRendezVous, type FiltreRendezVous } from "@/lib/services/rendez-vous";
import { statistiquesActivite, type DemandeActivite } from "@/lib/services/statistiques";
import { cles } from "./cles";

/*
 * Requêtes prêtes à l'emploi (clé + service), partagées par tous les écrans :
 *   const { data, error, isPending } = useQuery(requetes.rendezVous({ du: jour, au: jour }));
 */
export const requetes = {
  rendezVous: (filtre: FiltreRendezVous) =>
    queryOptions({ queryKey: cles.rendezVous.liste(filtre), queryFn: () => listerRendezVous(filtre) }),

  historiquePatient: (id: string) => queryOptions({ queryKey: cles.patients.historique(id), queryFn: () => historiquePatient(id) }),

  medecins: () => queryOptions({ queryKey: cles.medecins.liste(), queryFn: listerMedecins, staleTime: 5 * 60_000 }),

  activite: (demande: DemandeActivite) =>
    queryOptions({ queryKey: cles.statistiques.activite(demande), queryFn: () => statistiquesActivite(demande) }),

  dernieresActions: (taille: number) =>
    queryOptions({ queryKey: cles.audit.dernieres(taille), queryFn: () => dernieresActions(taille) }),
};

import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useMaintenant } from "@/components/horloge/HorlogeProvider";
import { annulerArrivee, marquerArrivee } from "@/lib/services/rendez-vous";
import type { RendezVous } from "@/lib/types";
import { cles } from "./cles";

/*
 * Mutations partagées par les écrans. Schéma commun :
 * - onMutate  : arrêt des lectures en cours, sauvegarde des listes en cache, mise à jour optimiste ;
 * - onError   : retour aux listes sauvegardées ;
 * - onSuccess : le RDV renvoyé par le serveur (avec sa nouvelle `version`) remplace l'ancien ;
 * - onSettled : invalidation de la racine du domaine.
 * Hors connexion, la mutation se met en pause (networkMode "online") et part au retour du réseau ;
 * l'affichage optimiste reste en place pendant l'attente.
 */

/** Ce qu'une mutation versionnée doit connaître d'un RDV : son id et la version affichée. */
export type CibleRendezVous = Pick<RendezVous, "id" | "version">;

type Sauvegarde = { listes: [readonly unknown[], RendezVous[] | undefined][] };

/** Applique `modifier` au RDV `id` dans toutes les listes de RDV en cache. */
function remplacerDansListes(queryClient: QueryClient, id: string, modifier: (rdv: RendezVous) => RendezVous) {
  queryClient.setQueriesData<RendezVous[]>({ queryKey: cles.rendezVous.listes }, (liste) =>
    liste?.map((r) => (r.id === id ? modifier(r) : r)),
  );
}

function useMutationArrivee(arrivee: boolean) {
  const queryClient = useQueryClient();
  const maintenant = useMaintenant();

  return useMutation<RendezVous, Error, CibleRendezVous, Sauvegarde>({
    mutationFn: ({ id, version }) => (arrivee ? marquerArrivee(id, version) : annulerArrivee(id, version)),
    onMutate: async ({ id }) => {
      await queryClient.cancelQueries({ queryKey: cles.rendezVous.listes });
      const listes = queryClient.getQueriesData<RendezVous[]>({ queryKey: cles.rendezVous.listes });
      remplacerDansListes(queryClient, id, (r) => ({ ...r, arriveLe: arrivee ? maintenant.toISOString() : null }));
      return { listes };
    },
    onError: (_erreur, _cible, sauvegarde) => {
      sauvegarde?.listes.forEach(([cle, donnees]) => queryClient.setQueryData(cle, donnees));
    },
    onSuccess: (rdv) => remplacerDansListes(queryClient, rdv.id, () => rdv),
    onSettled: () => queryClient.invalidateQueries({ queryKey: cles.rendezVous.tout }),
  });
}

/**
 * Arrivée en salle d'attente (secrétariat) :
 *   const { marquer, annuler } = useArrivee();
 *   marquer.mutate(rdv, { onSuccess: (maj) => toast avec « Annuler » → annuler.mutate(maj) });
 * Toujours passer le RDV renvoyé par le serveur à l'étape suivante : sa `version` a changé.
 */
export function useArrivee() {
  return { marquer: useMutationArrivee(true), annuler: useMutationArrivee(false) };
}

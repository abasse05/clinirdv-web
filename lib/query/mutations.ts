import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useMaintenant } from "@/components/horloge/HorlogeProvider";
import { creerCompte, modifierCompte, reinitialiserMotDePasse } from "@/lib/services/comptes";
import { creerMedecin, modifierMedecin } from "@/lib/services/medecins";
import { creerPatient, modifierPatient } from "@/lib/services/patients";
import {
  annulerArrivee,
  annulerRendezVous,
  changerStatut,
  creerRendezVous,
  marquerArrivee,
  reprogrammerRendezVous,
  restaurerStatut,
} from "@/lib/services/rendez-vous";
import type {
  AnnulerRendezVous,
  Compte,
  CompteEtMotDePasse,
  CreerCompte,
  CreerPatient,
  CreerRendezVous,
  EnregistrerMedecin,
  Medecin,
  ModifierCompte,
  ModifierPatient,
  Patient,
  RendezVous,
} from "@/lib/types";
import { cles } from "./cles";

/*
 * Mutations partagées par les écrans. Schéma commun (`useMutationRdv`) :
 * - onMutate  : arrêt des lectures en cours, sauvegarde des listes en cache, mise à jour optimiste ;
 * - onError   : retour aux listes sauvegardées ;
 * - onSuccess : le RDV renvoyé par le serveur (avec sa nouvelle `version`) remplace l'ancien ;
 * - onSettled : invalidation des RDV et des dossiers patients (dernière visite).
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

/**
 * Mutation versionnée d'un RDV, optimiste sur toutes les listes en cache.
 * `appliquer` : ce que l'écran affiche en attendant la réponse du serveur.
 */
function useMutationRdv<V extends CibleRendezVous>(
  mutationFn: (variables: V) => Promise<RendezVous>,
  appliquer: (rdv: RendezVous, variables: V) => RendezVous,
) {
  const queryClient = useQueryClient();
  return useMutation<RendezVous, Error, V, Sauvegarde>({
    mutationFn,
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: cles.rendezVous.listes });
      const listes = queryClient.getQueriesData<RendezVous[]>({ queryKey: cles.rendezVous.listes });
      remplacerDansListes(queryClient, variables.id, (r) => appliquer(r, variables));
      return { listes };
    },
    onError: (_erreur, _variables, sauvegarde) => {
      sauvegarde?.listes.forEach(([cle, donnees]) => queryClient.setQueryData(cle, donnees));
    },
    onSuccess: (rdv) => {
      remplacerDansListes(queryClient, rdv.id, () => rdv);
      queryClient.setQueryData(cles.rendezVous.fiche(rdv.id), rdv);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: cles.rendezVous.tout }),
        queryClient.invalidateQueries({ queryKey: cles.patients.tout }),
      ]),
  });
}

/**
 * Arrivée en salle d'attente (secrétariat) :
 *   const { marquer, annuler } = useArrivee();
 *   marquer.mutate(rdv, { onSuccess: (maj) => toast avec « Annuler » → annuler.mutate(maj) });
 * Toujours passer le RDV renvoyé par le serveur à l'étape suivante : sa `version` a changé.
 */
export function useArrivee() {
  const maintenant = useMaintenant();
  return {
    marquer: useMutationRdv<CibleRendezVous>(
      ({ id, version }) => marquerArrivee(id, version),
      (r) => ({ ...r, arriveLe: maintenant.toISOString() }),
    ),
    annuler: useMutationRdv<CibleRendezVous>(
      ({ id, version }) => annulerArrivee(id, version),
      (r) => ({ ...r, arriveLe: null }),
    ),
  };
}

/** Avant restauration, l'affichage optimiste remet le RDV planifié (sans motif d'annulation). */
const planifie = (r: RendezVous): RendezVous => ({ ...r, statut: "Planifie", motifAnnulation: null, commentaireAnnulation: null });

/**
 * Statut d'un RDV (médecin, secrétariat) :
 *   const { honorer, absent, annuler, restaurer } = useStatutRdv();
 *   honorer.mutateAsync(rdv) → toast « Annuler » → restaurer.mutateAsync(maj)   (version renvoyée par le serveur)
 *   annuler.mutateAsync({ ...rdv, demande })
 */
export function useStatutRdv() {
  return {
    honorer: useMutationRdv<CibleRendezVous>(
      ({ id, version }) => changerStatut(id, version, "Honore"),
      (r) => ({ ...r, statut: "Honore" }),
    ),
    absent: useMutationRdv<CibleRendezVous>(
      ({ id, version }) => changerStatut(id, version, "Absent"),
      (r) => ({ ...r, statut: "Absent" }),
    ),
    annuler: useMutationRdv<CibleRendezVous & { demande: AnnulerRendezVous }>(
      ({ id, version, demande }) => annulerRendezVous(id, version, demande),
      (r, { demande }) => ({ ...r, statut: "Annule", motifAnnulation: demande.motif, commentaireAnnulation: demande.commentaire ?? null }),
    ),
    restaurer: useMutationRdv<CibleRendezVous>(({ id, version }) => restaurerStatut(id, version), planifie),
  };
}

/**
 * Prise de RDV (secrétariat, Admin). Pas d'affichage optimiste : le serveur peut refuser le créneau (422, 409 pris
 * avec propositions, 409 patient déjà attendu) et l'assistant garde la saisie. Après succès : RDV, dossiers patients
 * (prochain RDV) et journal invalidés.
 */
export function useCreerRendezVous() {
  const queryClient = useQueryClient();
  return useMutation<RendezVous, Error, CreerRendezVous>({
    mutationFn: creerRendezVous,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: cles.rendezVous.tout }),
        queryClient.invalidateQueries({ queryKey: cles.patients.tout }),
        queryClient.invalidateQueries({ queryKey: cles.audit.tout }),
      ]),
  });
}

/**
 * Reprogrammation (déplacement du même RDV) : `reprogrammer.mutateAsync({ id, version, debut, fin })`.
 * Optimiste sur les listes en cache (le RDV change d'heure), retour en arrière sur erreur.
 */
export function useReprogrammerRdv() {
  return useMutationRdv<CibleRendezVous & { debut: string; fin: string }>(
    ({ id, version, debut }) => reprogrammerRendezVous(id, version, debut),
    (r, { debut, fin }) => ({ ...r, debut, fin }),
  );
}

/*
 * Dossiers patients (secrétariat, Admin). Pas d'affichage optimiste : l'enregistrement d'un formulaire attend
 * la réponse du serveur, qui peut refuser (400 par champ) ou demander une confirmation (409 doublon possible).
 * Après succès : la fiche en cache prend la réponse (nouvelle `version`), puis les listes de patients, les RDV
 * (nom et téléphone du patient y sont recopiés) et le journal sont invalidés.
 */

function useApresEnregistrementPatient() {
  const queryClient = useQueryClient();
  return {
    onSuccess: (patient: Patient) => queryClient.setQueryData(cles.patients.fiche(patient.id), patient),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: cles.patients.tout }),
        queryClient.invalidateQueries({ queryKey: cles.rendezVous.tout }),
        queryClient.invalidateQueries({ queryKey: cles.audit.tout }),
      ]),
  };
}

/** Création d'un dossier : `creer.mutateAsync({ ...donnees, doublonsConfirmes })`. */
export function useCreerPatient() {
  const apres = useApresEnregistrementPatient();
  return useMutation<Patient, Error, CreerPatient>({ mutationFn: creerPatient, ...apres });
}

/** Modification d'un dossier : `modifier.mutateAsync({ id, version, demande })` (champs modifiés seulement). */
export function useModifierPatient() {
  const apres = useApresEnregistrementPatient();
  return useMutation<Patient, Error, { id: string; version: string; demande: ModifierPatient }>({
    mutationFn: ({ id, version, demande }) => modifierPatient(id, version, demande),
    ...apres,
  });
}

/* ------------------------------------------------------------------ */
/* Administration : fiches médecins et comptes (non optimistes)        */
/* ------------------------------------------------------------------ */

/**
 * Après l'enregistrement d'une fiche : la fiche renvoyée remplace celle du cache ; médecins (liste, RDV à
 * reprogrammer), RDV (résumé du médecin recopié), statistiques, comptes (rattachement) et journal sont relus.
 */
function useApresEnregistrementMedecin() {
  const queryClient = useQueryClient();
  return {
    onSuccess: (medecin: Medecin) => queryClient.setQueryData(cles.medecins.fiche(medecin.id), medecin),
    onSettled: () =>
      Promise.all(
        [cles.medecins.tout, cles.rendezVous.tout, cles.statistiques.tout, cles.comptes.tout, cles.audit.tout].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  };
}

/** Création d'une fiche médecin. */
export function useCreerMedecin() {
  const apres = useApresEnregistrementMedecin();
  return useMutation<Medecin, Error, EnregistrerMedecin>({ mutationFn: creerMedecin, ...apres });
}

/** Modification d'une fiche : `modifier.mutateAsync({ id, version, demande })` (fiche complète, `rdvConfirmes?`). */
export function useModifierMedecin() {
  const apres = useApresEnregistrementMedecin();
  return useMutation<Medecin, Error, { id: string; version: string; demande: EnregistrerMedecin }>({
    mutationFn: ({ id, version, demande }) => modifierMedecin(id, version, demande),
    ...apres,
  });
}

/**
 * Après une action sur un compte : comptes, médecins (rattachement) et journal relus.
 * Le mot de passe temporaire éventuel n'est jamais écrit dans le cache : l'écran le garde dans son état local.
 */
function useApresActionCompte() {
  const queryClient = useQueryClient();
  return {
    onSettled: () =>
      Promise.all([cles.comptes.tout, cles.medecins.tout, cles.audit.tout].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  };
}

export function useCreerCompte() {
  const apres = useApresActionCompte();
  return useMutation<CompteEtMotDePasse, Error, CreerCompte>({ mutationFn: creerCompte, ...apres });
}

/** Rôle (et fiche rattachée) ou statut : `modifier.mutateAsync({ id, version, demande })`. */
export function useModifierCompte() {
  const apres = useApresActionCompte();
  return useMutation<Compte, Error, { id: string; version: string; demande: ModifierCompte }>({
    mutationFn: ({ id, version, demande }) => modifierCompte(id, version, demande),
    ...apres,
  });
}

export function useReinitialiserMotDePasse() {
  const apres = useApresActionCompte();
  return useMutation<CompteEtMotDePasse, Error, { id: string; version: string }>({
    mutationFn: ({ id, version }) => reinitialiserMotDePasse(id, version),
    ...apres,
  });
}

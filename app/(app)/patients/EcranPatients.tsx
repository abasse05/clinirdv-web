"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons/Icon";
import { useAujourdhui, useMaintenant } from "@/components/horloge/HorlogeProvider";
import { useSession } from "@/components/session/SessionProvider";
import { buttonClasses } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/Input";
import { EmptyState, SkeletonList } from "@/components/ui/States";
import { cn } from "@/lib/cn";
import { formatCompte, formatNombre } from "@/lib/format";
import { ROUTE_PATIENT_NOUVEAU } from "@/lib/navigation";
import { lienPatients } from "@/lib/patients";
import { useEnLigne } from "@/lib/query/en-ligne";
import { requetes } from "@/lib/query/requetes";
import type { PagePatients } from "@/lib/types";
import { PANNEAU, BandeauHorsLigne, ErreurChargement, useSignalerEchecActualisation } from "../_accueil/communs";
import { FichePatient } from "./FichePatient";
import { EnteteColonnes, LignePatient, Pagination } from "./ListePatients";

/*
 * Patients : liste avec recherche instantanée, fiche (P-Mobile 01 à 03, P-Bureau, BL-Patients, E-Etats).
 * État dans l'URL : `?q=&page=&patient=`. La frappe met à jour `?q=` après une courte pause (pas d'entrée
 * d'historique : `router.replace`), comme le formulaire de recherche du tableau de bord Secrétaire.
 * - Secrétaire, Admin : tous les patients ; « Nouveau patient », « Modifier », « Nouveau RDV ».
 * - Médecin : « Mes patients », ceux qui ont au moins un RDV avec lui (le serveur filtre), en lecture seule.
 * Mobile (< 1024 px) : liste en cartes, fiche plein écran (`?patient`). Ordinateur : tableau, fiche à droite.
 */

const TAILLE_PAGE = 20;
/** Pause de frappe avant de lancer la recherche (ms). */
const DELAI_RECHERCHE = 250;

export function EcranPatients({ q, page, patient: patientId }: { q: string; page: number; patient: string | null }) {
  const router = useRouter();
  const session = useSession();
  const aujourdhui = useAujourdhui();
  const maintenant = useMaintenant();
  const enLigne = useEnLigne();

  const estMedecin = session.role === "Medecin";
  const peutEditer = !estMedecin;
  const titre = estMedecin ? "Mes patients" : "Patients";

  /* ----------------------- Recherche instantanée ----------------------- */

  // `saisie` : texte du champ ; `envoye` : dernière valeur poussée dans l'URL. Si `q` change sans venir de la frappe
  // (bouton Précédent, lien), le champ reprend la valeur de l'URL.
  const [saisie, setSaisie] = useState(q);
  const [envoye, setEnvoye] = useState(q);
  const [qVu, setQVu] = useState(q);
  if (q !== qVu) {
    setQVu(q);
    if (q !== envoye) {
      setSaisie(q);
      setEnvoye(q);
    }
  }
  const rechercher = (texte: string) => {
    setEnvoye(texte);
    router.replace(lienPatients({ q: texte, page: 1, patient: patientId }), { scroll: false });
  };
  useEffect(() => {
    if (saisie === envoye) return;
    const minuteur = setTimeout(() => {
      setEnvoye(saisie);
      router.replace(lienPatients({ q: saisie, page: 1, patient: patientId }), { scroll: false });
    }, DELAI_RECHERCHE);
    return () => clearTimeout(minuteur);
  }, [saisie, envoye, patientId, router]);
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saisie !== q) rechercher(saisie);
  };

  /* ----------------------------- Données ----------------------------- */

  const recherche = q.trim();
  const liste = useQuery(requetes.patients({ q: recherche, page, taille: TAILLE_PAGE }));
  const fiche = useQuery({ ...requetes.patient(patientId ?? ""), enabled: !!patientId });
  const historique = useQuery({ ...requetes.historiquePatient(patientId ?? ""), enabled: !!patientId });
  useSignalerEchecActualisation(liste);
  useSignalerEchecActualisation(fiche);

  const donnees = liste.data;
  const erreurBloquante = liste.isError && !donnees;
  const enRecherche = saisie.trim() !== recherche || (liste.isPlaceholderData && liste.isFetching);
  const estompe = !enLigne && "opacity-60";

  const lien = (modif: { q?: string; page?: number; patient?: string | null }) =>
    lienPatients({ q: recherche, page, patient: patientId, ...modif });
  const lienPage = (n: number) => lien({ page: n });

  /** « 4 patients sur 35 · nom ou téléphone » pendant une recherche, sinon « 35 dossiers ». */
  const compteur = (d: PagePatients, avecNouveaux: boolean) =>
    recherche
      ? `${formatCompte(d.total, "patient")} sur ${formatNombre(d.totalDossiers)} · nom ou téléphone`
      : `${formatNombre(d.totalDossiers)} ${d.totalDossiers > 1 ? "dossiers" : "dossier"}${avecNouveaux ? ` · ${formatCompte(d.nouveauxCeMois, "nouveau", "nouveaux")} ce mois-ci` : ""}`;

  /* ----------------------------- États ----------------------------- */

  const champRecherche = (className?: string) => (
    <form action="/patients" method="get" role="search" onSubmit={onSubmit} className={className}>
      <SearchInput
        name="q"
        label="Rechercher par nom ou téléphone"
        placeholder="Nom, prénoms ou téléphone"
        autoComplete="off"
        enterKeyHint="search"
        maxLength={100}
        value={saisie}
        onChange={(e) => setSaisie(e.target.value)}
        onClear={() => {
          setSaisie("");
          rechercher("");
        }}
      />
    </form>
  );

  const nouveauPatient = (
    <Link href={ROUTE_PATIENT_NOUVEAU} className={buttonClasses({ variant: "principal" })}>
      <Icon name="plus" size={20} strokeWidth={2.4} />
      Nouveau patient
    </Link>
  );

  const erreur = (
    <div className={PANNEAU}>
      <ErreurChargement titre="Impossible de charger les patients" prefixe="PAT" erreur={liste.error} enCours={liste.isFetching} onReessayer={() => void liste.refetch()} />
    </div>
  );

  function vide(d: PagePatients) {
    if (recherche) {
      return (
        <EmptyState
          title="Aucun patient trouvé"
          description={
            peutEditer
              ? `Personne ne correspond à « ${recherche} ». Vérifiez le numéro ou créez la fiche du patient.`
              : `Personne ne correspond à « ${recherche} ». Vérifiez l’orthographe ou le numéro ; vous ne voyez que vos propres patients.`
          }
          action={
            peutEditer && (
              <Link href={ROUTE_PATIENT_NOUVEAU} className={buttonClasses({ variant: "principal", size: "lg" })}>
                <Icon name="plus" size={20} strokeWidth={2.4} />
                Créer un patient
              </Link>
            )
          }
        />
      );
    }
    if (d.total > 0) {
      return (
        <EmptyState
          title="Cette page est vide"
          description="La liste a changé depuis votre dernière visite."
          action={
            <Link href={lienPage(1)} className={buttonClasses({ variant: "secondaire" })}>
              Revenir à la première page
            </Link>
          }
        />
      );
    }
    return (
      <EmptyState
        title="Aucun patient"
        description={estMedecin ? "Vos patients apparaîtront ici après leur premier rendez-vous avec vous." : "Créez le premier dossier patient de la clinique."}
        action={peutEditer && nouveauPatient}
      />
    );
  }

  /** Liste, états compris. */
  function contenuListe(disposition: "carte" | "colonnes") {
    if (erreurBloquante) return erreur;
    if (!donnees) return <SkeletonList rows={disposition === "carte" ? 6 : 8} label="Chargement des patients…" />;
    if (donnees.items.length === 0) return vide(donnees);
    return (
      <div aria-busy={enRecherche || undefined} className={cn("flex flex-col", disposition === "carte" ? "gap-2" : "gap-1.5", estompe)}>
        {disposition === "colonnes" && <EnteteColonnes />}
        <ul className={cn("flex flex-col", disposition === "carte" ? "gap-2" : "gap-1.5")}>
          {donnees.items.map((p) => (
            <li key={p.id}>
              <LignePatient
                patient={p}
                href={lien({ patient: p.id })}
                disposition={disposition}
                selected={disposition === "colonnes" && p.id === patientId}
                maintenant={maintenant}
                aujourdhui={aujourdhui}
              />
            </li>
          ))}
        </ul>
        <Pagination page={page} taillePage={donnees.taillePage} total={donnees.total} lienPage={lienPage} />
      </div>
    );
  }

  const ficheProps = {
    fiche,
    historique,
    peutEditer,
    maintenant,
    lienRetour: lien({ patient: null }),
    libelleRetour: titre,
  };

  return (
    <main className="flex flex-col">
      {/* Mobile (P-Mobile 01 à 03). */}
      <div className="lg:hidden">
        {patientId ? (
          <div className="flex flex-col">
            {!enLigne && (
              <div className="px-4 pt-4">
                <BandeauHorsLigne misAJour={fiche.dataUpdatedAt} sansDonnees="La fiche s’affichera au retour du réseau." />
              </div>
            )}
            <div className={cn(estompe)}>
              <FichePatient disposition="ecran" {...ficheProps} />
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 px-4 pb-8 pt-6">
            <header className="flex items-center justify-between gap-3">
              <h1 className="font-titre text-titre-ecran font-extrabold tracking-tight">{titre}</h1>
              {peutEditer && (
                <Link href={ROUTE_PATIENT_NOUVEAU} aria-label="Nouveau patient" className={buttonClasses({ variant: "principal", className: "w-12 shrink-0 px-0" })}>
                  <Icon name="plus" size={22} strokeWidth={2.4} className="shrink-0" />
                </Link>
              )}
            </header>
            {champRecherche()}
            <p role="status" className="min-h-[1.5em] text-detail text-texte-2">
              {donnees && compteur(donnees, false)}
            </p>
            {!enLigne && <BandeauHorsLigne misAJour={liste.dataUpdatedAt} sansDonnees="La liste des patients s’affichera au retour du réseau." />}
            <section aria-label="Liste des patients">{contenuListe("carte")}</section>
          </div>
        )}
      </div>

      {/* Ordinateur (P-Bureau, BL-Patients). */}
      <div className="mx-auto hidden w-full max-w-[1400px] flex-col gap-5 px-10 pb-10 pt-8 lg:flex">
        {!enLigne && <BandeauHorsLigne misAJour={liste.dataUpdatedAt} sansDonnees="La liste des patients s’affichera au retour du réseau." />}
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-titre text-titre-page font-extrabold">{titre}</h1>
            <p role="status" className="min-h-[1.5em] text-corps text-texte-2">
              {donnees && compteur(donnees, true)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {champRecherche("w-[340px] max-w-full")}
            {peutEditer && nouveauPatient}
          </div>
        </header>

        <div className="flex flex-wrap items-start gap-6">
          <section aria-label="Liste des patients" className="@container min-w-0 flex-[999_1_600px]">
            {contenuListe("colonnes")}
          </section>
          {patientId && (
            <div className={cn("min-w-0 flex-[1_1_320px]", estompe)}>
              <FichePatient disposition="panneau" {...ficheProps} />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

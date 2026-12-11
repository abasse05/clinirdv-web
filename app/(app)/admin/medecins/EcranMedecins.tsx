"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@/components/icons/Icon";
import { useAujourdhui } from "@/components/horloge/HorlogeProvider";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState, SkeletonList } from "@/components/ui/States";
import { cn } from "@/lib/cn";
import { formatCompte, formatNombre, nomMedecin } from "@/lib/format";
import { ROUTE_ADMIN_MEDECINS, lienMedecins } from "@/lib/medecins";
import { useEnLigne } from "@/lib/query/en-ligne";
import { requetes } from "@/lib/query/requetes";
import type { Medecin } from "@/lib/types";
import { PANNEAU, BandeauHorsLigne, ErreurChargement, useSignalerEchecActualisation } from "../../_accueil/communs";
import { EnteteGestion, PastilleStatut, fondLigne } from "../_gestion/communs";
import { FicheMedecin, resumeMedecin } from "./FicheMedecin";

/*
 * Gestion des médecins, Admin (G-Mobile 01-02, G-Bureau-Medecins, BL-GMedecins, E-Etats). État dans l'URL :
 * `?medecin=<id>` (fiche) ou `?nouveau=1` (création).
 * Mobile (< 1024 px) : en-tête « Gestion » et bascule Médecins | Comptes, liste en cartes, fiche plein écran.
 * Ordinateur : tableau Médecin · Spécialité · Horaires · Statut · RDV sem., fiche en panneau à droite.
 * « RDV sem. » : RDV non annulés de la semaine en cours (statistiques d'activité, Admin).
 */

/**
 * Grille commune à l'en-tête et aux lignes. Sous 768 px de liste (fiche ouverte à côté), la spécialité et les
 * horaires passent sous le nom : un nom n'est jamais coupé au milieu d'un mot.
 */
const GRILLE =
  "grid grid-cols-[minmax(0,1fr)_112px_80px] gap-3 @3xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.6fr)_112px_80px]";

function EnteteColonnes() {
  return (
    <div aria-hidden="true" className={cn(GRILLE, "px-4 pb-1 text-detail font-bold uppercase tracking-wider text-texte-2")}>
      <span>Médecin</span>
      <span className="hidden @3xl:block">Spécialité</span>
      <span className="hidden @3xl:block">Horaires</span>
      <span>Statut</span>
      <span className="whitespace-nowrap text-right">RDV sem.</span>
    </div>
  );
}

function LigneMedecin({
  medecin,
  href,
  disposition,
  selected,
  rdvSemaine,
}: {
  medecin: Medecin;
  href: string;
  disposition: "carte" | "colonnes";
  selected: boolean;
  rdvSemaine: number | null;
}) {
  const nom = nomMedecin(medecin);
  const avatar = <Avatar nom={`${medecin.nom} ${medecin.prenoms}`} size={disposition === "carte" ? "md" : "sm"} />;
  const resume = resumeMedecin(medecin);

  if (disposition === "carte") {
    return (
      <Link href={href} className={cn("flex min-h-[76px] items-center gap-3 rounded-carte px-3.5 py-3 text-encre transition-colors", fondLigne(selected))}>
        {avatar}
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 break-words font-bold leading-tight">{nom}</span>
            <PastilleStatut actif={medecin.actif} />
          </span>
          <span className="mt-0.5 block text-detail text-texte-2">{medecin.specialite}</span>
          <span className={cn("block text-detail", medecin.actif ? "text-texte-3" : "font-semibold text-absent-fg")}>{resume}</span>
        </span>
        <Icon name="chevronRight" className="shrink-0 text-texte-3" />
      </Link>
    );
  }

  return (
    <Link
      href={href}
      scroll={false}
      aria-current={selected ? "true" : undefined}
      className={cn(GRILLE, "min-h-14 items-center rounded-carte px-4 py-2 text-encre transition-colors", fondLigne(selected))}
    >
      <span className="flex min-w-0 items-center gap-3">
        {avatar}
        <span className="min-w-0">
          <span className="block break-words font-bold leading-tight">{nom}</span>
          <span className="block text-detail text-texte-2 @3xl:hidden">{medecin.specialite}</span>
          <span className={cn("block text-detail @3xl:hidden", medecin.actif ? "text-texte-3" : "font-semibold text-absent-fg")}>{resume}</span>
        </span>
      </span>
      <span className="hidden min-w-0 break-words text-detail text-texte-2 @3xl:block">
        <span className="sr-only">Spécialité : </span>
        {medecin.specialite}
      </span>
      <span className={cn("hidden min-w-0 text-detail @3xl:block", medecin.actif ? "text-texte-2" : "font-semibold text-absent-fg")}>
        <span className="sr-only">Horaires : </span>
        {resume}
      </span>
      <span>
        <PastilleStatut actif={medecin.actif} />
      </span>
      <span className="text-right font-titre text-titre-carte font-bold">
        <span className="sr-only">RDV cette semaine : </span>
        {rdvSemaine === null ? <span className="text-texte-3">—</span> : formatNombre(rdvSemaine)}
      </span>
    </Link>
  );
}

export function EcranMedecins({ medecin: medecinId, nouveau }: { medecin: string | null; nouveau: boolean }) {
  const aujourdhui = useAujourdhui();
  const enLigne = useEnLigne();

  const liste = useQuery(requetes.medecins());
  const fiche = useQuery({ ...requetes.medecin(medecinId ?? ""), enabled: !!medecinId });
  const comptes = useQuery(requetes.comptes());
  const activite = useQuery(requetes.activite({ periode: "semaine", date: aujourdhui }));
  useSignalerEchecActualisation(liste);

  const medecins = liste.data;
  const ouvert = nouveau || !!medecinId;
  const estompe = !enLigne && "opacity-60";
  const rdvSemaine = (id: string): number | null => {
    if (!activite.data) return null;
    const ligne = activite.data.parMedecin.find((p) => p.medecin.id === id);
    return ligne ? ligne.total - ligne.annules : 0;
  };
  const actifs = medecins?.filter((m) => m.actif).length ?? 0;
  const compteur = medecins && `${formatCompte(medecins.length, "médecin")} · ${formatCompte(actifs, "actif")}`;

  const ajouter = (
    <Link href={lienMedecins({ nouveau: true })} scroll={false} className={buttonClasses({ variant: "principal" })}>
      <Icon name="plus" size={20} strokeWidth={2.4} />
      Ajouter un médecin
    </Link>
  );

  function contenuListe(disposition: "carte" | "colonnes") {
    if (liste.isError && !medecins) {
      return (
        <div className={PANNEAU}>
          <ErreurChargement titre="Impossible de charger les médecins" prefixe="MED" erreur={liste.error} enCours={liste.isFetching} onReessayer={() => void liste.refetch()} />
        </div>
      );
    }
    if (!medecins) return <SkeletonList rows={5} label="Chargement des médecins…" />;
    if (medecins.length === 0) {
      return <EmptyState title="Aucun médecin" description="Ajoutez la fiche du premier médecin de la clinique : nom, spécialité et horaires." action={ajouter} />;
    }
    return (
      <div className={cn("flex flex-col", disposition === "carte" ? "gap-2" : "gap-1.5", estompe)}>
        {disposition === "colonnes" && <EnteteColonnes />}
        <ul className={cn("flex flex-col", disposition === "carte" ? "gap-2" : "gap-1.5")}>
          {medecins.map((m) => (
            <li key={m.id}>
              <LigneMedecin
                medecin={m}
                href={lienMedecins({ medecin: m.id })}
                disposition={disposition}
                selected={disposition === "colonnes" && m.id === medecinId}
                rdvSemaine={rdvSemaine(m.id)}
              />
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const ficheProps = { fiche, creation: nouveau, comptes, lienRetour: ROUTE_ADMIN_MEDECINS };

  return (
    <main className="flex flex-col">
      {/* Mobile (G-Mobile 01-02). */}
      <div className="lg:hidden">
        {ouvert ? (
          <div className="flex flex-col">
            {!enLigne && (
              <div className="px-4 pt-4">
                <BandeauHorsLigne misAJour={fiche.dataUpdatedAt} sansDonnees="La fiche s’affichera au retour du réseau." />
              </div>
            )}
            <FicheMedecin disposition="ecran" {...ficheProps} />
          </div>
        ) : (
          <div className="flex flex-col gap-3 px-4 pb-8 pt-6">
            <EnteteGestion
              actif={ROUTE_ADMIN_MEDECINS}
              action={
                <Link href={lienMedecins({ nouveau: true })} aria-label="Ajouter un médecin" className={buttonClasses({ variant: "principal", className: "w-12 shrink-0 px-0" })}>
                  <Icon name="plus" size={22} strokeWidth={2.4} className="shrink-0" />
                </Link>
              }
            />
            <p role="status" className="min-h-[1.5em] text-detail text-texte-2">
              {compteur}
            </p>
            {!enLigne && <BandeauHorsLigne misAJour={liste.dataUpdatedAt} sansDonnees="La liste des médecins s’affichera au retour du réseau." />}
            <section aria-label="Liste des médecins">{contenuListe("carte")}</section>
          </div>
        )}
      </div>

      {/* Ordinateur (G-Bureau-Medecins, BL-GMedecins). */}
      <div className="mx-auto hidden w-full max-w-[1400px] flex-col gap-5 px-10 pb-10 pt-8 lg:flex">
        {!enLigne && <BandeauHorsLigne misAJour={liste.dataUpdatedAt} sansDonnees="La liste des médecins s’affichera au retour du réseau." />}
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-titre text-titre-page font-extrabold">Médecins</h1>
            <p role="status" className="min-h-[1.5em] text-corps text-texte-2">
              {compteur}
            </p>
          </div>
          {ajouter}
        </header>

        <div className="flex flex-wrap items-start gap-6">
          <section aria-label="Liste des médecins" className="@container min-w-0 flex-[999_1_520px]">
            {contenuListe("colonnes")}
          </section>
          {ouvert && (
            <div className={cn("min-w-0 flex-[1_1_380px]", estompe)}>
              <FicheMedecin disposition="panneau" {...ficheProps} />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

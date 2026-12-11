"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Icon } from "@/components/icons/Icon";
import { useAujourdhui } from "@/components/horloge/HorlogeProvider";
import { useSession } from "@/components/session/SessionProvider";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClasses } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Segmented";
import { EmptyState, SkeletonList } from "@/components/ui/States";
import { cn } from "@/lib/cn";
import {
  FILTRES_COMPTES,
  FILTRE_COMPTES_LIBELLES,
  ROLE_COURT,
  ROUTE_ADMIN_COMPTES,
  comparerComptes,
  compterFiltres,
  filtrerComptes,
  lienComptes,
  type FiltreComptes,
} from "@/lib/comptes";
import { formatCompte, formatDerniereConnexion, formatDesactivation, formatNombre } from "@/lib/format";
import { useEnLigne } from "@/lib/query/en-ligne";
import { requetes } from "@/lib/query/requetes";
import type { Compte } from "@/lib/types";
import { PANNEAU, BandeauHorsLigne, ErreurChargement, useSignalerEchecActualisation } from "../../_accueil/communs";
import { EnteteGestion, PastilleStatut, fondLigne } from "../_gestion/communs";
import { CompteIntrouvable, FormulaireCompte, PanneauCompte, type MotDePasseAffiche } from "./CompteAdmin";

/*
 * Comptes utilisateurs, Admin (G-Mobile 03 à 06, G-Bureau-Comptes, BL-GComptes, E-Etats). État dans l'URL :
 * `?filtre=`, `?compte=<id>` (panneau d'actions), `?nouveau=1[&medecin=<id>]` (création).
 * Mobile (< 1024 px) : en-tête « Gestion » et bascule Médecins | Comptes, puces de filtre, liste en cartes ;
 * compte et création en plein écran. Ordinateur : tableau Nom · E-mail · Rôle · Statut · Dernière connexion,
 * panneau à droite.
 * Le mot de passe temporaire (création, réinitialisation) reste dans l'état de cet écran : il disparaît en quittant
 * la page et n'est jamais redemandé au serveur.
 */

/**
 * Grille commune à l'en-tête et aux lignes. Sous 768 px de liste (panneau ouvert à côté), l'e-mail et la dernière
 * connexion passent sous le nom : un nom n'est jamais coupé au milieu d'un mot.
 */
const GRILLE =
  "grid grid-cols-[minmax(0,1fr)_88px_120px] gap-3 @3xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1.5fr)_96px_120px_minmax(0,1fr)]";

function EnteteColonnes() {
  return (
    <div aria-hidden="true" className={cn(GRILLE, "px-4 pb-1 text-detail font-bold uppercase tracking-wider text-texte-2")}>
      <span>Nom</span>
      <span className="hidden @3xl:block">E-mail</span>
      <span>Rôle</span>
      <span>Statut</span>
      <span className="hidden @3xl:block">Dernière connexion</span>
    </div>
  );
}

/** « aujourd’hui 08h10 », ou « désactivé le 7 déc. » pour un compte désactivé. */
function texteConnexion(c: Compte, aujourdhui: string): string {
  if (!c.actif && c.desactiveLe) return formatDesactivation(c.desactiveLe, aujourdhui);
  return formatDerniereConnexion(c.derniereConnexion, aujourdhui);
}

function LigneCompte({
  compte,
  href,
  disposition,
  selected,
  soiMeme,
  aujourdhui,
}: {
  compte: Compte;
  href: string;
  disposition: "carte" | "colonnes";
  selected: boolean;
  soiMeme: boolean;
  aujourdhui: string;
}) {
  const avatar = <Avatar nom={compte.nomComplet.replace(/^Dr\.?\s+/i, "")} size={disposition === "carte" ? "md" : "sm"} />;
  const nom = (
    <span className="min-w-0 break-words font-bold leading-tight">
      {compte.nomComplet}
      {soiMeme && <span className="font-semibold text-texte-2"> (vous)</span>}
    </span>
  );
  const connexion = texteConnexion(compte, aujourdhui);

  if (disposition === "carte") {
    return (
      <Link href={href} className={cn("flex min-h-[76px] items-center gap-3 rounded-carte px-3.5 py-3 text-encre transition-colors", fondLigne(selected), !compte.actif && "opacity-80")}>
        {avatar}
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {nom}
            {!compte.actif && <PastilleStatut actif={false} inactif="Désactivé" />}
          </span>
          <span className="mt-0.5 block text-detail text-texte-2">
            {ROLE_COURT[compte.role]} · <span className="break-all">{compte.email}</span>
          </span>
          <span className="block text-detail text-texte-3">{compte.actif ? `Connexion : ${connexion}` : connexion.replace(/^./, (c) => c.toUpperCase())}</span>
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
          <span className="block">{nom}</span>
          <span className="block break-all text-detail text-texte-2 @3xl:hidden">{compte.email}</span>
          <span className="block text-detail text-texte-3 @3xl:hidden">{compte.actif ? `Connexion : ${connexion}` : connexion.replace(/^./, (c) => c.toUpperCase())}</span>
        </span>
      </span>
      <span className="hidden min-w-0 break-all text-detail text-texte-2 @3xl:block">
        <span className="sr-only">E-mail : </span>
        {compte.email}
      </span>
      <span className="text-detail font-semibold">
        <span className="sr-only">Rôle : </span>
        {ROLE_COURT[compte.role]}
      </span>
      <span>
        <PastilleStatut actif={compte.actif} inactif="Désactivé" />
      </span>
      <span className="hidden text-detail text-texte-2 @3xl:block">
        <span className="sr-only">Dernière connexion : </span>
        {compte.actif ? connexion : "—"}
      </span>
    </Link>
  );
}

export function EcranComptes({ filtre, compte: compteId, nouveau, medecin }: { filtre: FiltreComptes; compte: string | null; nouveau: boolean; medecin: string | null }) {
  const router = useRouter();
  const session = useSession();
  const aujourdhui = useAujourdhui();
  const enLigne = useEnLigne();
  const [motDePasse, setMotDePasse] = useState<MotDePasseAffiche | null>(null);

  const liste = useQuery(requetes.comptes());
  const medecins = useQuery(requetes.medecins());
  useSignalerEchecActualisation(liste);

  const comptes = liste.data ? [...liste.data].sort(comparerComptes) : undefined;
  const filtres = comptes ? compterFiltres(comptes) : null;
  const visibles = comptes ? filtrerComptes(comptes, filtre) : undefined;
  const compte = compteId ? comptes?.find((c) => c.id === compteId) : undefined;
  const ouvert = nouveau || !!compteId;
  const estompe = !enLigne && "opacity-60";
  const lienRetour = lienComptes({ filtre });
  const actifs = comptes?.filter((c) => c.actif).length ?? 0;
  const compteur = comptes && `${formatCompte(comptes.length, "compte")} · ${formatCompte(actifs, "actif")}`;

  const nouveauCompte = (
    <Link href={lienComptes({ filtre, nouveau: true })} scroll={false} className={buttonClasses({ variant: "principal" })}>
      <Icon name="plus" size={20} strokeWidth={2.4} />
      Nouveau compte
    </Link>
  );

  const puces = (
    <div role="group" aria-label="Filtrer les comptes" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
      {FILTRES_COMPTES.map((f) => (
        <Chip key={f} pressed={f === filtre} onClick={() => router.replace(lienComptes({ filtre: f, compte: compteId }), { scroll: false })} className="shrink-0">
          {FILTRE_COMPTES_LIBELLES[f]}
          {filtres && <span className="ml-1.5 text-detail opacity-80">{formatNombre(filtres[f])}</span>}
        </Chip>
      ))}
    </div>
  );

  function contenuListe(disposition: "carte" | "colonnes") {
    if (liste.isError && !comptes) {
      return (
        <div className={PANNEAU}>
          <ErreurChargement titre="Impossible de charger les comptes" prefixe="CPT" erreur={liste.error} enCours={liste.isFetching} onReessayer={() => void liste.refetch()} />
        </div>
      );
    }
    if (!visibles) return <SkeletonList rows={6} label="Chargement des comptes…" />;
    if (visibles.length === 0) {
      return filtre === "tous" ? (
        <EmptyState title="Aucun compte" description="Créez le premier compte de la clinique." action={nouveauCompte} />
      ) : (
        <EmptyState
          title={filtre === "desactives" ? "Aucun compte désactivé" : `Aucun compte ${FILTRE_COMPTES_LIBELLES[filtre]} actif`}
          description="Changez de filtre pour voir les autres comptes."
          action={
            <Link href={lienComptes({ compte: compteId })} scroll={false} className={buttonClasses({ variant: "secondaire" })}>
              Voir tous les comptes
            </Link>
          }
        />
      );
    }
    return (
      <div className={cn("flex flex-col", disposition === "carte" ? "gap-2" : "gap-1.5", estompe)}>
        {disposition === "colonnes" && <EnteteColonnes />}
        <ul className={cn("flex flex-col", disposition === "carte" ? "gap-2" : "gap-1.5")}>
          {visibles.map((c) => (
            <li key={c.id}>
              <LigneCompte
                compte={c}
                href={lienComptes({ filtre, compte: c.id })}
                disposition={disposition}
                selected={disposition === "colonnes" && c.id === compteId}
                soiMeme={c.id === session.id}
                aujourdhui={aujourdhui}
              />
            </li>
          ))}
        </ul>
      </div>
    );
  }

  function panneau(disposition: "ecran" | "panneau") {
    const ecran = disposition === "ecran";
    const cadre = ecran ? "px-4 pt-6" : PANNEAU;
    if (nouveau) {
      if (!medecins.data) {
        if (medecins.isError) {
          return (
            <div className={cadre}>
              <ErreurChargement titre="Impossible de charger les fiches médecins" prefixe="MED" erreur={medecins.error} enCours={medecins.isFetching} onReessayer={() => void medecins.refetch()} />
            </div>
          );
        }
        return (
          <div className={cadre}>
            <SkeletonList rows={4} label="Chargement du formulaire…" />
          </div>
        );
      }
      return <FormulaireCompte medecins={medecins.data} medecinInitial={medecin} disposition={disposition} lienRetour={lienRetour} onCree={setMotDePasse} />;
    }
    if (!comptes) {
      if (liste.isError) return null; // erreur déjà affichée à la place de la liste
      return (
        <div className={cadre}>
          <SkeletonList rows={4} label="Chargement du compte…" />
        </div>
      );
    }
    if (!compte) {
      return (
        <div className={cadre}>
          <CompteIntrouvable lienRetour={lienRetour} />
        </div>
      );
    }
    return (
      <PanneauCompte
        key={compte.id}
        compte={compte}
        comptes={comptes}
        medecins={medecins.data ?? []}
        disposition={disposition}
        lienRetour={lienRetour}
        motDePasse={motDePasse?.compteId === compte.id ? motDePasse : null}
        onMotDePasse={setMotDePasse}
        onOublierMotDePasse={() => setMotDePasse(null)}
        recharger={() => void liste.refetch()}
      />
    );
  }

  return (
    <main className="flex flex-col">
      {/* Mobile (G-Mobile 03 à 06). */}
      <div className="lg:hidden">
        {ouvert ? (
          <div className={cn("flex flex-col", estompe)}>{panneau("ecran")}</div>
        ) : (
          <div className="flex flex-col gap-3 px-4 pb-8 pt-6">
            <EnteteGestion
              actif={ROUTE_ADMIN_COMPTES}
              action={
                <Link href={lienComptes({ filtre, nouveau: true })} aria-label="Nouveau compte" className={buttonClasses({ variant: "principal", className: "w-12 shrink-0 px-0" })}>
                  <Icon name="plus" size={22} strokeWidth={2.4} className="shrink-0" />
                </Link>
              }
            />
            {puces}
            <p role="status" className="min-h-[1.5em] text-detail text-texte-2">
              {compteur}
            </p>
            {!enLigne && <BandeauHorsLigne misAJour={liste.dataUpdatedAt} sansDonnees="La liste des comptes s’affichera au retour du réseau." />}
            <section aria-label="Liste des comptes">{contenuListe("carte")}</section>
          </div>
        )}
      </div>

      {/* Ordinateur (G-Bureau-Comptes, BL-GComptes). */}
      <div className="mx-auto hidden w-full max-w-[1400px] flex-col gap-5 px-10 pb-10 pt-8 lg:flex">
        {!enLigne && <BandeauHorsLigne misAJour={liste.dataUpdatedAt} sansDonnees="La liste des comptes s’affichera au retour du réseau." />}
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-titre text-titre-page font-extrabold">Comptes</h1>
            <p role="status" className="min-h-[1.5em] text-corps text-texte-2">
              {compteur}
            </p>
          </div>
          {nouveauCompte}
        </header>
        {puces}
        <div className="flex flex-wrap items-start gap-6">
          <section aria-label="Liste des comptes" className="@container min-w-0 flex-[999_1_520px]">
            {contenuListe("colonnes")}
          </section>
          {ouvert && <div className={cn("min-w-0 flex-[1_1_380px]", estompe)}>{panneau("panneau")}</div>}
        </div>
      </div>
    </main>
  );
}

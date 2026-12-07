"use client";

import Link from "next/link";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import { useMaintenant, useAujourdhui } from "@/components/horloge/HorlogeProvider";
import { Icon } from "@/components/icons/Icon";
import { DashboardHero } from "@/components/layout/DashboardHero";
import { ESPACE_ACTION_FLOTTANTE, FloatingActionLink } from "@/components/layout/FloatingAction";
import { AppointmentCard, NextPatientCard } from "@/components/rdv/AppointmentCard";
import { CancelledRow, DayCounters, DoctorPresenceRow } from "@/components/rdv/DaySummary";
import { useSession } from "@/components/session/SessionProvider";
import { Button, buttonClasses } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/Input";
import { EmptyState, ErrorState, Notice, Skeleton, SkeletonList } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { ApiError, messageErreur } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDateTitre, formatHeure, nomPatient, prenomDe } from "@/lib/format";
import { useEnLigne } from "@/lib/query/en-ligne";
import { requetes } from "@/lib/query/requetes";
import type { RendezVous } from "@/lib/types";
import { medecinsPresents, resumerJournee, type Journee } from "./journee";
import { useNoterArrivee } from "./useNoterArrivee";

/*
 * Tableau de bord du secrétariat, conforme aux maquettes C-Mobile 02, C-Bureau-Tableau et E-Etats.
 * Mobile : en-tête DashboardHero, carte compacte du prochain arrivant, « Ensuite », annulations, bouton flottant.
 * Ordinateur (≥ 1024 px) : en-tête avec recherche, prochain arrivant en colonnes + chiffres du jour,
 * « La journée » en tableau, annulations et médecins présents en colonne de droite.
 * Les deux mises en page sont rendues séparément (`contents lg:hidden` / `hidden lg:contents`).
 */

const NOUVEAU_RDV = "/rendez-vous/nouveau";
const PANNEAU = "rounded-panneau bg-surface p-[22px] shadow-[inset_0_0_0_1px_var(--filet)]";

export function TableauSecretaire() {
  const session = useSession();
  const maintenant = useMaintenant();
  const jour = useAujourdhui();
  const enLigne = useEnLigne();
  const rdvs = useQuery(requetes.rendezVous({ du: jour, au: jour }));
  const medecins = useQuery(requetes.medecins());
  const noterArrivee = useNoterArrivee();
  useSignalerEchecActualisation(rdvs);

  const journee = useMemo(() => (rdvs.data ? resumerJournee(rdvs.data, maintenant) : null), [rdvs.data, maintenant]);
  const presents = useMemo(
    () => (medecins.data && rdvs.data ? medecinsPresents(medecins.data, rdvs.data, jour) : null),
    [medecins.data, rdvs.data, jour],
  );
  const prenom = prenomDe(session.nomComplet);
  /** Erreur sans données en cache : elle remplace le contenu. Avec un cache, un toast suffit. */
  const erreurBloquante = rdvs.isError && !rdvs.data;
  const lienRdv = (r: RendezVous) => `/agenda?date=${jour}&rdv=${encodeURIComponent(r.id)}`;
  const estompe = !enLigne && "opacity-60";

  return (
    <main className={cn("flex flex-col", ESPACE_ACTION_FLOTTANTE)}>
      <DashboardHero
        className="lg:hidden"
        jour={jour}
        utilisateur={session.nomComplet}
        salutation={`Bonjour ${prenom},`}
        chiffre={journee ? journee.total : erreurBloquante ? "–" : <Skeleton className="h-12 w-16 rounded-xl" />}
        libelle="rendez-vous aujourd’hui"
      >
        {journee ? (
          <DayCounters compteurs={journee.compteurs} surface="structure" />
        ) : (
          !erreurBloquante && <Skeleton className="h-[30px] w-64 rounded-full" />
        )}
      </DashboardHero>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3.5 px-[18px] pt-5 lg:gap-7 lg:px-11 lg:pb-11 lg:pt-9">
        {!enLigne && <BandeauHorsLigne misAJour={rdvs.dataUpdatedAt} />}

        <header className="hidden flex-wrap items-center justify-between gap-5 lg:flex">
          <div>
            <p className="text-[15px] font-semibold text-texte-2">
              {formatDateTitre(jour)} · {formatHeure(maintenant)}
            </p>
            <h1 className="mt-1 font-titre text-[44px] font-extrabold leading-[1.05] tracking-[-0.02em]">Bonjour {prenom}, bonne journée.</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <form action="/patients" method="get" role="search" className="w-[290px] max-w-full">
              <SearchInput name="q" label="Rechercher un patient" placeholder="Nom ou téléphone du patient" />
            </form>
            <Link href={NOUVEAU_RDV} className={buttonClasses()}>
              <Icon name="plus" strokeWidth={2.4} />
              Nouveau RDV
            </Link>
          </div>
        </header>

        {erreurBloquante ? (
          <div className={PANNEAU}>
            <ErreurChargement
              titre="Impossible de charger les rendez-vous du jour"
              prefixe="RDV"
              erreur={rdvs.error}
              enCours={rdvs.isFetching}
              onReessayer={() => void rdvs.refetch()}
            />
          </div>
        ) : (
          <>
            {/* Mobile (C-Mobile 02) : un seul empilement espacé de 14 px. */}
            <div className="contents lg:hidden">
              <ProchainArrivantMobile journee={journee} maintenant={maintenant} />

              <section aria-labelledby="titre-ensuite" className={cn("flex flex-col gap-3.5", estompe)}>
                <h2 id="titre-ensuite" className="mx-1 mt-1.5 font-titre text-xl font-bold">
                  Ensuite
                </h2>
                {!journee ? (
                  <SkeletonList rows={2} label="Chargement de votre journée…" />
                ) : journee.total === 0 ? (
                  <JourneeVide />
                ) : journee.ensuite.length === 0 ? (
                  <p className="mx-1 text-sm text-texte-2">Aucun autre rendez-vous à venir aujourd’hui.</p>
                ) : (
                  <ul className="flex flex-col gap-3.5">
                    {journee.ensuite.map((r) => (
                      <li key={r.id}>
                        <AppointmentCard rdv={r} disposition="compacte" href={lienRdv(r)} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {journee && journee.total > 0 && (
                <section aria-labelledby="titre-annulations-mobile" className={cn("flex flex-col gap-3.5", estompe)}>
                  <h2 id="titre-annulations-mobile" className="mx-1 mt-1.5 font-titre text-xl font-bold">
                    Annulations du jour
                  </h2>
                  <ListeAnnulations journee={journee} presentation="carte" />
                </section>
              )}
            </div>

            {/* Ordinateur (C-Bureau-Tableau). */}
            <div className="hidden lg:contents">
              <div className="flex flex-wrap gap-[18px]">
                <ProchainArrivantBureau journee={journee} maintenant={maintenant} onArrivee={noterArrivee} />
                <ChiffresDuJour journee={journee} />
              </div>

              <div className="flex flex-wrap gap-8">
                <section aria-labelledby="titre-journee" className={cn("min-w-0 flex-[999_1_520px]", estompe)}>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h2 id="titre-journee" className="font-titre text-2xl font-bold">
                      La journée
                    </h2>
                    <Link
                      href={`/agenda?date=${jour}`}
                      className="inline-flex min-h-11 items-center text-sm font-bold text-action underline underline-offset-2"
                    >
                      Ouvrir l’agenda
                    </Link>
                  </div>
                  {!journee ? (
                    <SkeletonList rows={6} label="Chargement de votre journée…" />
                  ) : journee.total === 0 ? (
                    <JourneeVide />
                  ) : (
                    <ol className="flex flex-col gap-1.5">
                      {journee.rdvs.map((r) => (
                        <li key={r.id}>
                          <AppointmentCard rdv={r} disposition="colonnes" href={lienRdv(r)} />
                        </li>
                      ))}
                    </ol>
                  )}
                </section>

                <aside aria-label="Résumé de la journée" className={cn("flex min-w-0 flex-[1_1_280px] flex-col gap-6", estompe)}>
                  <section aria-labelledby="titre-annulations" className={PANNEAU}>
                    <h2 id="titre-annulations" className="mb-2.5 font-titre text-xl font-bold">
                      Annulations du jour
                    </h2>
                    {journee ? <ListeAnnulations journee={journee} presentation="ligne" /> : <SkeletonList rows={2} label="Chargement des annulations…" />}
                  </section>

                  <section aria-labelledby="titre-presents" className={PANNEAU}>
                    <h2 id="titre-presents" className="mb-2.5 font-titre text-xl font-bold">
                      Médecins présents
                    </h2>
                    {medecins.isError && !medecins.data ? (
                      <ErreurChargement
                        titre="Impossible de charger les médecins"
                        prefixe="MED"
                        erreur={medecins.error}
                        enCours={medecins.isFetching}
                        onReessayer={() => void medecins.refetch()}
                      />
                    ) : !presents ? (
                      <SkeletonList rows={4} label="Chargement des médecins…" />
                    ) : presents.length === 0 ? (
                      <p className="text-sm text-texte-2">Aucun médecin en consultation aujourd’hui.</p>
                    ) : (
                      <ul>
                        {presents.map(({ medecin, nombreRdv }) => (
                          <li key={medecin.id}>
                            <DoctorPresenceRow medecin={medecin} nombreRdv={nombreRdv} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </aside>
              </div>
            </div>
          </>
        )}
      </div>

      <FloatingActionLink href={NOUVEAU_RDV} label="Nouveau RDV" labelAccessible="Nouveau RDV : prendre un rendez-vous" />
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* Blocs                                                               */
/* ------------------------------------------------------------------ */

const PLUS_PERSONNE = {
  title: "Plus aucun patient attendu aujourd’hui",
  description: "Les patients restants sont déjà en salle d’attente, ou leurs rendez-vous sont passés.",
};

/** Mobile : carte compacte, sans action (maquette C-Mobile). */
function ProchainArrivantMobile({ journee, maintenant }: { journee: Journee | null; maintenant: Date }) {
  if (!journee) {
    return (
      <div aria-busy="true">
        <span className="sr-only">Chargement du prochain arrivant…</span>
        <Skeleton className="h-24 rounded-panneau" />
      </div>
    );
  }
  if (journee.total === 0) return null;
  if (!journee.prochain) {
    return (
      <div className={PANNEAU}>
        <EmptyState {...PLUS_PERSONNE} className="py-4" />
      </div>
    );
  }
  return <NextPatientCard rdv={journee.prochain} maintenant={maintenant} titre="Prochain arrivant" detail="medecin" disposition="compacte" />;
}

/** Ordinateur : carte en colonnes avec « Patient arrivé » et « Appeler » (maquette C-Bureau-Tableau). */
function ProchainArrivantBureau({
  journee,
  maintenant,
  onArrivee,
}: {
  journee: Journee | null;
  maintenant: Date;
  onArrivee: (rdv: RendezVous) => void;
}) {
  const place = "min-w-0 flex-[2_1_420px]";
  if (!journee) {
    return (
      <div aria-busy="true" className={place}>
        <span className="sr-only">Chargement du prochain arrivant…</span>
        <Skeleton className="h-[190px] rounded-panneau" />
      </div>
    );
  }
  if (journee.total === 0) return null;
  const rdv = journee.prochain;
  if (!rdv) {
    return (
      <div className={cn(PANNEAU, place)}>
        <EmptyState {...PLUS_PERSONNE} className="py-4" />
      </div>
    );
  }
  const nom = nomPatient(rdv.patient);
  return (
    <NextPatientCard
      rdv={rdv}
      maintenant={maintenant}
      titre="Prochain arrivant"
      detail="medecin"
      disposition="colonnes"
      telephone
      className={place}
      actions={
        <>
          <Button
            variant="structure"
            size="sm"
            aria-label={`Patient arrivé : ${nom}`}
            onClick={(e) => {
              // La carte passe aussitôt au patient suivant : un double-clic ne doit pas le marquer aussi.
              if (e.detail > 1) return;
              onArrivee(rdv);
            }}
          >
            Patient arrivé
          </Button>
          <a href={`tel:${rdv.patient.telephone}`} aria-label={`Appeler ${nom}`} className={buttonClasses({ variant: "contour", size: "sm" })}>
            Appeler
          </a>
        </>
      }
    />
  );
}

/** Carte « Chiffres du jour » (ordinateur ; sur mobile, les chiffres sont dans l'en-tête). */
function ChiffresDuJour({ journee }: { journee: Journee | null }) {
  return (
    <section
      aria-label="Chiffres du jour"
      aria-busy={!journee || undefined}
      className="flex min-w-0 flex-[1_1_280px] flex-col justify-between gap-3.5 rounded-panneau bg-structure px-7 py-[26px] text-sur-structure"
    >
      {journee ? (
        <>
          <p>
            <span className="font-titre text-[64px] font-extrabold leading-none">{journee.total}</span>
            <span className="ml-2 font-semibold">rendez-vous aujourd’hui</span>
          </p>
          <DayCounters compteurs={journee.compteurs} surface="structure" />
        </>
      ) : (
        <>
          <span className="sr-only">Chargement des chiffres du jour…</span>
          <Skeleton className="h-16 w-24 rounded-xl" />
          <Skeleton className="h-[30px] w-full rounded-full" />
        </>
      )}
    </section>
  );
}

function ListeAnnulations({ journee, presentation }: { journee: Journee; presentation: "carte" | "ligne" }) {
  if (journee.annulations.length === 0) return <p className="text-sm text-texte-2">Aucune annulation aujourd’hui.</p>;
  return (
    <ul className={cn("flex flex-col", presentation === "carte" && "gap-2")}>
      {journee.annulations.map((r) => (
        <li key={r.id}>
          <CancelledRow rdv={r} presentation={presentation} />
        </li>
      ))}
    </ul>
  );
}

function JourneeVide() {
  return (
    <div className={PANNEAU}>
      <EmptyState
        title="Aucun rendez-vous aujourd’hui"
        description="Aucun patient n’est attendu pour l’instant."
        action={
          <Link href={NOUVEAU_RDV} className={buttonClasses()}>
            <Icon name="plus" strokeWidth={2.4} />
            Nouveau RDV
          </Link>
        }
      />
    </div>
  );
}

function ErreurChargement({
  titre,
  prefixe,
  erreur,
  enCours,
  onReessayer,
}: {
  titre: string;
  prefixe: string;
  erreur: unknown;
  enCours: boolean;
  onReessayer: () => void;
}) {
  const status = erreur instanceof ApiError ? erreur.status : 0;
  return (
    <ErrorState
      title={titre}
      description={messageErreur(erreur)}
      code={`ERR-${prefixe}-${status}`}
      icon={status === 403 ? "lock" : "alert"}
      action={
        <Button variant="secondaire" loading={enCours} loadingLabel="Nouvel essai…" onClick={onReessayer}>
          Réessayer
        </Button>
      }
    />
  );
}

/** Bandeau E-Etats : heure des données affichées (dernier chargement réussi). */
function BandeauHorsLigne({ misAJour }: { misAJour: number }) {
  return (
    <Notice ton="hors-ligne" titre="Hors connexion.">
      {misAJour > 0
        ? `Données de ${formatHeure(new Date(misAJour))}. Les modifications reprendront au retour du réseau.`
        : "Les rendez-vous s’afficheront au retour du réseau."}
    </Notice>
  );
}

/** Échec d'une actualisation alors que des données sont affichées : toast « Réessayer », une fois par échec. */
function useSignalerEchecActualisation(requete: UseQueryResult<RendezVous[]>) {
  const { show } = useToast();
  const dernierSignale = useRef(0);
  const { isRefetchError, errorUpdatedAt, error, refetch } = requete;
  useEffect(() => {
    if (!isRefetchError || errorUpdatedAt === dernierSignale.current) return;
    dernierSignale.current = errorUpdatedAt;
    show({
      kind: "erreur",
      message: (
        <>
          <strong>Actualisation impossible.</strong> {messageErreur(error)}
        </>
      ),
      action: { label: "Réessayer", onAction: () => void refetch() },
    });
  }, [isRefetchError, errorUpdatedAt, error, refetch, show]);
}

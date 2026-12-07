"use client";

import Link from "next/link";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useMaintenant, useAujourdhui } from "@/components/horloge/HorlogeProvider";
import { Icon } from "@/components/icons/Icon";
import { DashboardHero } from "@/components/layout/DashboardHero";
import { ESPACE_ACTION_FLOTTANTE, FloatingActionLink } from "@/components/layout/FloatingAction";
import { AppointmentCard, NextPatientCard, NowLine } from "@/components/rdv/AppointmentCard";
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
 * Tableau de bord du secrétariat (maquettes C-Mobile 02, C-Bureau-Tableau, E-Etats).
 * Mobile : en-tête DashboardHero, prochain arrivant, « Ensuite », annulations, bouton flottant.
 * Ordinateur (≥ 1024 px) : en-tête avec recherche, prochain arrivant + chiffres du jour,
 * « La journée » complète, annulations et médecins présents en colonne de droite.
 */

const NOUVEAU_RDV = "/rendez-vous/nouveau";
const PANNEAU = "rounded-[26px] bg-surface p-[22px] shadow-[inset_0_0_0_1px_var(--filet)]";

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
  const lienAgenda = `/agenda?date=${jour}`;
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

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-5 sm:px-6 lg:px-10 lg:pt-8">
        {!enLigne && <BandeauHorsLigne misAJour={rdvs.dataUpdatedAt} />}

        <header className="hidden flex-wrap items-end justify-between gap-4 lg:flex">
          <div>
            <p className="text-sm font-semibold text-texte-2">
              {formatDateTitre(jour)} · {formatHeure(maintenant)}
            </p>
            <h1 className="mt-1 font-titre text-4xl font-extrabold tracking-tight">Bonjour {prenom}, bonne journée.</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <form action="/patients" method="get" role="search" className="w-80">
              <SearchInput name="q" label="Rechercher un patient par nom ou téléphone" placeholder="Rechercher un patient…" />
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
            <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
              <ProchainArrivant journee={journee} maintenant={maintenant} onArrivee={noterArrivee} />
              <ChiffresDuJour journee={journee} />
            </div>

            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
              {/* Mobile : Ensuite + annulations ; ordinateur : toute la journée. */}
              <div className={cn("flex min-w-0 flex-col gap-6", estompe)}>
                <Bloc id="ensuite" titre="Ensuite" lien={{ href: lienAgenda, label: "Ouvrir l’agenda" }} className="lg:hidden">
                  {!journee ? (
                    <SkeletonList rows={2} label="Chargement de votre journée…" />
                  ) : journee.total === 0 ? (
                    <JourneeVide />
                  ) : journee.ensuite.length === 0 ? (
                    <p className="text-sm text-texte-2">Aucun autre rendez-vous à venir aujourd’hui.</p>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {journee.ensuite.map((r) => (
                        <li key={r.id}>
                          <AppointmentCard rdv={r} href={lienRdv(r)} />
                        </li>
                      ))}
                    </ul>
                  )}
                </Bloc>

                {journee && journee.total > 0 && (
                  <Bloc id="annulations-mobile" titre="Annulations du jour" className="lg:hidden">
                    <ListeAnnulations journee={journee} presentation="carte" />
                  </Bloc>
                )}

                <Bloc id="journee" titre="La journée" lien={{ href: lienAgenda, label: "Ouvrir l’agenda" }} className="hidden lg:flex">
                  {!journee ? (
                    <SkeletonList rows={6} label="Chargement de votre journée…" />
                  ) : journee.total === 0 ? (
                    <JourneeVide />
                  ) : (
                    <ol className="flex flex-col gap-1.5">
                      {journee.rdvs.map((r) => (
                        <li key={r.id} className="flex flex-col gap-1.5">
                          {r.id === journee.premierApresMaintenant && <NowLine heure={formatHeure(maintenant)} />}
                          <AppointmentCard rdv={r} href={lienRdv(r)} />
                        </li>
                      ))}
                      {journee.premierApresMaintenant === null && (
                        <li>
                          <NowLine heure={formatHeure(maintenant)} />
                        </li>
                      )}
                    </ol>
                  )}
                </Bloc>
              </div>

              <aside aria-label="Résumé de la journée" className={cn("hidden min-w-0 flex-col gap-6 lg:flex", estompe)}>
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

function Bloc({
  id,
  titre,
  lien,
  className,
  children,
}: {
  id: string;
  titre: string;
  lien?: { href: string; label: string };
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`titre-${id}`} className={cn("flex flex-col gap-3", className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={`titre-${id}`} className="font-titre text-xl font-bold lg:text-2xl">
          {titre}
        </h2>
        {lien && (
          <Link href={lien.href} className="inline-flex min-h-11 items-center text-sm font-bold text-action underline-offset-2 hover:underline">
            {lien.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function ProchainArrivant({
  journee,
  maintenant,
  onArrivee,
}: {
  journee: Journee | null;
  maintenant: Date;
  onArrivee: (rdv: RendezVous) => void;
}) {
  if (!journee) {
    return (
      <div aria-busy="true">
        <span className="sr-only">Chargement du prochain arrivant…</span>
        <Skeleton className="h-[230px] rounded-[26px]" />
      </div>
    );
  }
  if (journee.total === 0) return null;
  const rdv = journee.prochain;
  if (!rdv) {
    return (
      <div className={PANNEAU}>
        <EmptyState
          title="Plus aucun patient attendu aujourd’hui"
          description="Les patients restants sont déjà en salle d’attente, ou leurs rendez-vous sont passés."
          className="py-6"
        />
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
      telephone
      actions={
        <>
          <Button
            variant="structure"
            icon={<Icon name="check" strokeWidth={2.4} />}
            aria-label={`Patient arrivé : ${nom}`}
            onClick={(e) => {
              // La carte passe aussitôt au patient suivant : un double-clic ne doit pas le marquer aussi.
              if (e.detail > 1) return;
              onArrivee(rdv);
            }}
          >
            Patient arrivé
          </Button>
          <a href={`tel:${rdv.patient.telephone}`} aria-label={`Appeler ${nom}`} className={buttonClasses({ variant: "secondaire" })}>
            <Icon name="phone" />
            Appeler
          </a>
        </>
      }
    />
  );
}

/** Carte « Chiffres du jour » (ordinateur uniquement : sur mobile, les chiffres sont dans l'en-tête). */
function ChiffresDuJour({ journee }: { journee: Journee | null }) {
  return (
    <section
      aria-label="Chiffres du jour"
      aria-busy={!journee || undefined}
      className="hidden flex-col justify-between gap-3.5 rounded-panneau bg-structure p-7 text-sur-structure lg:flex"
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

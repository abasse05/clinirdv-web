"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useAujourdhui, useMaintenant } from "@/components/horloge/HorlogeProvider";
import { DashboardHero } from "@/components/layout/DashboardHero";
import { AppointmentActions } from "@/components/rdv/AppointmentActions";
import { AppointmentCard, ArrivalBadge, FreeSlot, NextPatientCard, NowLine, PauseRow } from "@/components/rdv/AppointmentCard";
import { useSession } from "@/components/session/SessionProvider";
import { buttonClasses } from "@/components/ui/Button";
import { StatTile } from "@/components/ui/StatTile";
import { EmptyState, ErrorState, Skeleton, SkeletonList } from "@/components/ui/States";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { accorder, formatDateTitre, formatHeure, formatJourDate, nomPatient } from "@/lib/format";
import { ajouterJours } from "@/lib/horloge";
import { ROUTE_COMPTE } from "@/lib/navigation";
import { useEnLigne } from "@/lib/query/en-ligne";
import { requetes } from "@/lib/query/requetes";
import type { RendezVous } from "@/lib/types";
import { PANNEAU, BandeauHorsLigne, ErreurChargement, useSignalerEchecActualisation } from "./communs";
import { ACCUEIL, DetailRendezVous, lienFiche, useDerniereVisite } from "./DetailRendezVous";
import { construireJournee, resumeJournee, type JourneeMedecin } from "./journeeMedecin";
import { useActionsRdv } from "./useActionsRdv";

/*
 * Tableau de bord du médecin, « Ma journée », conforme aux maquettes M-Mobile (01, 02, 04), M-Bureau et E-Etats.
 * Mobile : en-tête avec la carte du prochain patient et 3 tuiles, puis la journée ; `?rdv=<id>` ouvre le détail (02).
 * Ordinateur (≥ 1024 px) : carte du RDV choisi (`?rdv`) ou du prochain patient avec ses actions, tuiles,
 * et la journée en tableau, la ligne de la carte surlignée.
 * Les deux mises en page sont rendues séparément (`lg:hidden` / `hidden lg:block`).
 * Le serveur ne renvoie au médecin que ses propres RDV et sa propre fiche.
 */

const VOIR_MA_SEMAINE = "/agenda?vue=semaine";
const lienRdv = (id: string) => `${ACCUEIL}?rdv=${encodeURIComponent(id)}`;

export function TableauMedecin({ rdvId }: { rdvId: string | null }) {
  const session = useSession();
  const maintenant = useMaintenant();
  const jour = useAujourdhui();
  const enLigne = useEnLigne();
  const rdvs = useQuery(requetes.rendezVous({ du: jour, au: jour }));
  const medecins = useQuery(requetes.medecins());
  const actions = useActionsRdv();
  useSignalerEchecActualisation(rdvs);

  // Pour un médecin, GET /api/medecins ne renvoie que sa propre fiche.
  const medecin = medecins.data?.[0] ?? null;
  const journee = useMemo(
    () => (rdvs.data ? construireJournee(rdvs.data, medecin, jour, maintenant) : null),
    [rdvs.data, medecin, jour, maintenant],
  );
  const vide = journee?.total === 0;
  // Journée vide : prochaine consultation dans les 30 jours (31 jours au plus par requête).
  const suite = useQuery({ ...requetes.rendezVous({ du: ajouterJours(jour, 1), au: ajouterJours(jour, 30) }), enabled: vide });
  const prochaineConsultation = suite.data?.find((r) => r.statut === "Planifie") ?? null;

  const erreurBloquante = rdvs.isError && !rdvs.data;
  const choisi = rdvId ? (journee?.rdvs.find((r) => r.id === rdvId) ?? null) : null;
  // « Bonjour Dr N’Guessan » (nom de la fiche) ; « Bonjour » seul pendant le chargement, pour ne pas changer de nom
  // sous les yeux de l'utilisateur ; nom du compte si la fiche est introuvable.
  const salutation = medecin ? `Bonjour Dr ${medecin.nom}` : medecins.isPending ? "Bonjour" : `Bonjour ${session.nomComplet}`;
  const estompe = !enLigne && "opacity-60";
  const erreur = (
    <div className={PANNEAU}>
      {rdvs.error instanceof ApiError && rdvs.error.status === 403 ? (
        // E-Etats « Accès refusé (403) · Médecin », sans nom de patient ni de confrère (inconnus ici, et couverts
        // par le secret médical). « Retour à ma journée » quitte le détail `?rdv` et relance le chargement.
        <ErrorState
          title="Ce dossier n’est pas accessible"
          description="Vous ne voyez que vos propres patients et rendez-vous."
          icon="lock"
          action={
            <Link href={ACCUEIL} onClick={() => void rdvs.refetch()} className={buttonClasses({ variant: "secondaire" })}>
              Retour à ma journée
            </Link>
          }
        />
      ) : (
        <ErreurChargement
          titre="Impossible de charger votre journée"
          prefixe="RDV"
          erreur={rdvs.error}
          enCours={rdvs.isFetching}
          onReessayer={() => void rdvs.refetch()}
        />
      )}
    </div>
  );
  const journeeVide = (
    <EmptyState
      title="Aucun rendez-vous aujourd’hui"
      description={
        suite.isPending
          ? "Recherche de votre prochaine consultation…"
          : prochaineConsultation
            ? `Votre prochaine consultation est ${formatJourDate(prochaineConsultation.debut)} à ${formatHeure(prochaineConsultation.debut)} avec ${nomPatient(prochaineConsultation.patient)}.`
            : "Aucune consultation prévue dans les 30 prochains jours."
      }
      action={
        <Link href={VOIR_MA_SEMAINE} className={buttonClasses()}>
          Voir ma semaine
        </Link>
      }
    />
  );

  return (
    <main className="flex flex-col">
      {/* Mobile (M-Mobile 01, 02, 04). */}
      <div className="lg:hidden">
        {rdvId ? (
          <div className="flex flex-col gap-3.5 pt-4">
            {!enLigne && <BandeauHorsLigne misAJour={rdvs.dataUpdatedAt} />}
            {erreurBloquante ? (
              <div className="px-4">{erreur}</div>
            ) : !journee ? (
              <div className="px-5">
                <SkeletonList rows={4} label="Chargement du rendez-vous…" />
              </div>
            ) : choisi ? (
              <div className={cn(estompe)}>
                <DetailRendezVous rdv={choisi} maintenant={maintenant} actions={actions} />
              </div>
            ) : (
              <div className="px-4">
                <div className={PANNEAU}>
                  <ErrorState
                    title="Ce rendez-vous n’est pas dans votre journée"
                    description="Il a peut-être été déplacé, ou il concerne un autre jour. Vous ne voyez que vos propres patients et rendez-vous."
                    icon="calendar"
                    action={
                      <Link href={ACCUEIL} className={buttonClasses({ variant: "secondaire" })}>
                        Retour à ma journée
                      </Link>
                    }
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            <DashboardHero jour={jour} utilisateur={session.nomComplet} salutation={salutation} hrefProfil={ROUTE_COMPTE}>
              {!erreurBloquante && !vide && <EnTeteMobile journee={journee} maintenant={maintenant} />}
            </DashboardHero>
            <div className="flex flex-col gap-2 px-4 pt-3.5">
              {!enLigne && <BandeauHorsLigne misAJour={rdvs.dataUpdatedAt} />}
              {erreurBloquante ? (
                erreur
              ) : vide ? (
                <div className="pt-5">{journeeVide}</div>
              ) : (
                <section aria-labelledby="titre-journee-mobile" className={cn("flex flex-col gap-2", estompe)}>
                  <h2 id="titre-journee-mobile" className="mx-1 mb-0.5 mt-1 font-titre text-titre-section font-bold leading-normal">
                    Ma journée
                  </h2>
                  {journee ? (
                    <ListeJournee journee={journee} maintenant={maintenant} disposition="carte" />
                  ) : (
                    <SkeletonList rows={6} label="Chargement de votre journée…" />
                  )}
                </section>
              )}
            </div>
          </>
        )}
      </div>

      {/* Ordinateur (M-Bureau). */}
      <div className="mx-auto hidden w-full max-w-7xl flex-col gap-6 px-10 pb-10 pt-9 lg:flex">
        {!enLigne && <BandeauHorsLigne misAJour={rdvs.dataUpdatedAt} />}
        <header>
          <p className="text-corps font-semibold text-texte-2">
            {formatDateTitre(jour)} · {formatHeure(maintenant)}
          </p>
          <h1 className="mt-1 font-titre text-titre-page font-extrabold leading-none">{salutation}.</h1>
        </header>

        {erreurBloquante ? (
          erreur
        ) : vide ? (
          <div className="flex flex-col gap-4">
            <div className={PANNEAU}>{journeeVide}</div>
            <PhrasePerimetre />
          </div>
        ) : (
          <div className="flex flex-wrap items-start gap-6">
            <div className={cn("flex min-w-0 flex-[1_1_420px] flex-col gap-4", estompe)}>
              <CarteBureau journee={journee} rdv={choisi ?? journee?.prochain ?? null} maintenant={maintenant} actions={actions} />
              <TuilesBureau journee={journee} />
              <PhrasePerimetre />
            </div>

            <section aria-labelledby="titre-journee" className={cn("flex min-w-0 flex-[1_1_460px] flex-col gap-2", estompe)}>
              <div className="flex items-center justify-between gap-3">
                <h2 id="titre-journee" className="font-titre text-titre-section font-bold leading-normal">
                  Ma journée
                </h2>
                {journee && <span className="text-detail text-texte-2">{resumeJournee(journee)}</span>}
              </div>
              {journee ? (
                <ListeJournee
                  journee={journee}
                  maintenant={maintenant}
                  disposition="colonnes"
                  selectionId={(choisi ?? journee.prochain)?.id ?? null}
                />
              ) : (
                <SkeletonList rows={8} label="Chargement de votre journée…" />
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* Blocs                                                               */
/* ------------------------------------------------------------------ */

/** Dans l'en-tête mobile : carte-lien du prochain patient et 3 tuiles en voile (squelettes au chargement). */
function EnTeteMobile({ journee, maintenant }: { journee: JourneeMedecin | null; maintenant: Date }) {
  if (!journee) {
    return (
      <div aria-busy="true">
        <span className="sr-only">Chargement de votre journée…</span>
        <Skeleton className="h-[92px] rounded-bloc" />
        <div className="mt-3 grid grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[54px] rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }
  const { honores, restants, absentsAnnules } = journee.tuiles;
  return (
    <>
      {journee.prochain && (
        <NextPatientCard rdv={journee.prochain} maintenant={maintenant} disposition="entete" href={lienRdv(journee.prochain.id)} />
      )}
      <div className={cn("grid grid-cols-3 gap-2", journee.prochain && "mt-3")}>
        <StatTile ton="voile" taille="sm" valeur={honores} libelle={accorder(honores, "honoré")} />
        <StatTile ton="voile" taille="sm" valeur={restants} libelle={accorder(restants, "restant")} />
        <StatTile ton="voile" taille="sm" valeur={absentsAnnules} libelle="absent / annulé" />
      </div>
    </>
  );
}

/** Ordinateur : carte du RDV choisi ou du prochain patient, avec dernière visite, arrivée et actions. */
function CarteBureau({
  journee,
  rdv,
  maintenant,
  actions,
}: {
  journee: JourneeMedecin | null;
  rdv: RendezVous | null;
  maintenant: Date;
  actions: ReturnType<typeof useActionsRdv>;
}) {
  if (!journee) {
    return (
      <div aria-busy="true">
        <span className="sr-only">Chargement du prochain patient…</span>
        <Skeleton className="h-[300px] rounded-panneau" />
      </div>
    );
  }
  if (!rdv) {
    return (
      <div className={PANNEAU}>
        <EmptyState title="Plus aucun patient attendu aujourd’hui" description="Vos consultations du jour sont terminées." className="py-4" />
      </div>
    );
  }
  return (
    <NextPatientCard
      rdv={rdv}
      maintenant={maintenant}
      titre={rdv.id === journee.prochain?.id ? "Prochain patient" : "Rendez-vous choisi"}
      complement={<ComplementBureau rdv={rdv} />}
      actions={
        <AppointmentActions
          rdv={rdv}
          disposition="ligne"
          maintenant={maintenant}
          enCours={actions.enCoursPour(rdv.id)}
          onHonorer={() => actions.marquerHonore(rdv)}
          onAbsent={() => actions.marquerAbsent(rdv)}
          onAnnuler={(demande) => actions.annulerRdv(rdv, demande)}
        />
      }
    />
  );
}

/** « Dernière visite : 12 août 2026 · fiche patient », précédée de l'arrivée en salle d'attente s'il y a lieu. */
function ComplementBureau({ rdv }: { rdv: RendezVous }) {
  const visite = useDerniereVisite(rdv);
  return (
    <>
      {rdv.statut === "Planifie" && rdv.arriveLe && (
        <span className="my-1 block">
          <ArrivalBadge arriveLe={rdv.arriveLe} />
        </span>
      )}
      {visite.date ? `Dernière visite : ${visite.date}` : visite.texte === "Première visite" ? "Première visite" : `Dernière visite : ${visite.texte}`}
      {" · "}
      <Link href={lienFiche(rdv.patient.id)} className="text-action underline underline-offset-2">
        fiche patient
      </Link>
    </>
  );
}

function TuilesBureau({ journee }: { journee: JourneeMedecin | null }) {
  if (!journee) {
    return (
      <div aria-busy="true" className="grid grid-cols-3 gap-3">
        <span className="sr-only">Chargement des chiffres du jour…</span>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-[94px] rounded-bloc" />
        ))}
      </div>
    );
  }
  const { honores, restants, absentsAnnules } = journee.tuiles;
  return (
    <div aria-label="Chiffres du jour" role="group" className="grid grid-cols-3 gap-3">
      <StatTile ton="structure" valeur={honores} libelle={accorder(honores, "honoré")} />
      <StatTile ton="surface" valeur={restants} libelle={accorder(restants, "restant")} />
      <StatTile ton="surface" valeur={absentsAnnules} libelle="absent · annulé" />
    </div>
  );
}

function PhrasePerimetre() {
  return (
    <p className="text-corps leading-normal text-texte-2">
      Vous ne voyez que vos propres patients et rendez-vous. Pour prendre un nouveau RDV, adressez-vous au secrétariat.
    </p>
  );
}

/** Journée chronologique : RDV, créneaux libres (non réservables), pause et ligne « Maintenant ». */
function ListeJournee({
  journee,
  maintenant,
  disposition,
  selectionId = null,
}: {
  journee: JourneeMedecin;
  maintenant: Date;
  disposition: "carte" | "colonnes";
  selectionId?: string | null;
}) {
  const bureau = disposition === "colonnes";
  return (
    <ol className="flex flex-col gap-2">
      {journee.elements.map((e) => {
        switch (e.type) {
          case "rdv":
            return (
              <li key={e.rdv.id}>
                <AppointmentCard
                  rdv={e.rdv}
                  point="motif"
                  disposition={disposition}
                  href={lienRdv(e.rdv.id)}
                  scroll={bureau ? false : undefined}
                  selected={bureau && e.rdv.id === selectionId}
                  className="w-full"
                />
              </li>
            );
          case "libre":
            return (
              <li key={`libre-${e.debut}`}>
                <FreeSlot heure={formatHeure(e.debut)} reservable={false} disposition={disposition} />
              </li>
            );
          case "pause":
            return (
              <li key={`pause-${e.debut}`}>
                <PauseRow debut={e.debut} fin={e.fin} />
              </li>
            );
          case "maintenant":
            return (
              <li key="maintenant">
                <NowLine heure={formatHeure(maintenant)} />
              </li>
            );
        }
      })}
    </ol>
  );
}

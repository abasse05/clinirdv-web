"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { keepPreviousData, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useMemo } from "react";
import { AuditRow } from "@/components/audit/AuditDiff";
import { useAujourdhui, useMaintenant } from "@/components/horloge/HorlogeProvider";
import { Icon } from "@/components/icons/Icon";
import { useSession } from "@/components/session/SessionProvider";
import { BarList, Histogram, type ColonneHistogramme } from "@/components/stats/Charts";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClasses } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { EmptyState, ErrorState, Skeleton, SkeletonList } from "@/components/ui/States";
import { ROUTE_JOURNAL, lienJournal } from "@/lib/audit";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  formatBarreHeure,
  formatBarreJour,
  formatBarreSemaine,
  formatCompte,
  formatHeure,
  formatJourMois,
  formatPeriode,
  formatPeriodeComparaison,
  formatPourcentage,
  formatVariation,
  motifCourt,
  nomMedecin,
} from "@/lib/format";
import { ajouterJours, jourDeSemaine } from "@/lib/horloge";
import { PERIODE_DEFAUT, PERIODE_LIBELLES, PERIODES, decalerPeriode, plagePeriode, type Periode } from "@/lib/periodes";
import { useEnLigne } from "@/lib/query/en-ligne";
import { ROUTE_COMPTE } from "@/lib/navigation";
import { requetes } from "@/lib/query/requetes";
import { OBJECTIF_TAUX_ANNULATION, evolution, objectifDepasse, regrouperParSemaine, tauxAnnulation } from "@/lib/statistiques";
import type { AuditEntry, PageResult, StatistiquesActivite } from "@/lib/types";
import { PANNEAU, BandeauHorsLigne, ErreurChargement, useSignalerEchecActualisation } from "./communs";

/*
 * Vue d'ensemble de l'Admin, conforme aux maquettes AD-Bureau (ordinateur), M-Mobile 05 (mobile), BL-Admin et E-Etats.
 * Période (Jour, Semaine, Mois) et date de référence dans l'URL : `/?periode=semaine&date=2026-12-07`,
 * la semaine en cours par défaut. Flèches précédent / suivant et « Aujourd’hui » : ajout hors maquette, validé.
 * Les deux mises en page sont rendues séparément (`lg:hidden` / `hidden lg:flex`).
 * Mobile : carte « Activité par médecin » après l’histogramme, ajout hors planche M-Mobile 05, à la demande du client
 * (même BarList, mêmes données et même tri que sur ordinateur).
 * Indicateurs et règles : docs/api/regles-statistiques.md, lib/statistiques.ts.
 */

const ACCUEIL = "/";
const JOURNAL = ROUTE_JOURNAL;
const TAILLE_JOURNAL = 6;
const TAILLE_JOURNAL_MOBILE = 3;

const lienPeriode = (periode: Periode, date: string) => `${ACCUEIL}?${new URLSearchParams({ periode, date })}`;
const lienEntree = (id: string) => lienJournal({ entree: id });

const DE_LA_PERIODE: Record<Periode, string> = { jour: "du jour", semaine: "de la semaine", mois: "du mois" };
const PERIODE_EN_COURS: Record<Periode, string> = { jour: "aujourd’hui", semaine: "cette semaine", mois: "ce mois-ci" };
const NAVIGATION: Record<Periode, { precedent: string; suivant: string }> = {
  jour: { precedent: "Jour précédent", suivant: "Jour suivant" },
  semaine: { precedent: "Semaine précédente", suivant: "Semaine suivante" },
  mois: { precedent: "Mois précédent", suivant: "Mois suivant" },
};
/** Vue Jour un dimanche : ni variation ni répartition, la clinique est fermée. */
const FERME = "Clinique fermée le dimanche";
const OPTIONS_PERIODE = PERIODES.map((p) => ({ value: p, label: PERIODE_LIBELLES[p] }));
/** Panneau d'un graphique sur mobile (histogramme, activité par médecin). */
const PANNEAU_MOBILE = "rounded-bloc bg-surface px-4 py-3.5 shadow-[inset_0_0_0_1px_var(--filet)]";

export function TableauAdmin({ periode: periodeUrl, date: dateUrl }: { periode: Periode | null; date: string | null }) {
  const router = useRouter();
  const session = useSession();
  const aujourdhui = useAujourdhui();
  const maintenant = useMaintenant();
  const enLigne = useEnLigne();

  const periode = periodeUrl ?? PERIODE_DEFAUT;
  const date = dateUrl ?? aujourdhui;
  const plage = plagePeriode(periode, date);
  const enCours = plage.du <= aujourdhui && aujourdhui <= plage.au;

  const activite = useQuery({ ...requetes.activite({ periode, date }), placeholderData: keepPreviousData });
  const journal = useQuery(requetes.dernieresActions(TAILLE_JOURNAL));
  useSignalerEchecActualisation(activite);

  // Pendant un changement de période, les chiffres de la période précédente restent affichés, estompés.
  const stats = activite.data;
  const enTransition = activite.isPlaceholderData;
  const erreurBloquante = activite.isError && !stats;
  const textes = useMemo(
    () => (stats && !enTransition ? construireTextes(stats, periode, aujourdhui, enCours) : null),
    [stats, enTransition, periode, aujourdhui, enCours],
  );
  const colonnes = useMemo(
    () => (stats && !enTransition ? colonnesHistogramme(stats, periode, aujourdhui, formatHeure(maintenant).slice(0, 2)) : null),
    [stats, enTransition, periode, aujourdhui, maintenant],
  );
  const estompe = (!enLigne || enTransition) && "opacity-60";
  const dimancheJour = periode === "jour" && jourDeSemaine(date) === 7;

  const changerPeriode = (p: Periode) => router.replace(lienPeriode(p, date), { scroll: false });

  // « Aujourd’hui » : seulement quand la période affichée ne contient pas aujourd'hui.
  const retourAujourdhui = !enCours && (
    <Link href={`${ACCUEIL}?${new URLSearchParams({ periode })}`} scroll={false} className={buttonClasses({ variant: "contour", size: "sm", className: "shrink-0" })}>
      Aujourd’hui
    </Link>
  );
  const fleches = (
    <div className="flex shrink-0 items-center gap-1">
      <Link
        href={lienPeriode(periode, decalerPeriode(periode, date, -1))}
        scroll={false}
        aria-label={NAVIGATION[periode].precedent}
        className={buttonClasses({ variant: "fantome", size: "sm", className: "w-11 px-0" })}
      >
        <Icon name="chevronLeft" />
      </Link>
      <Link
        href={lienPeriode(periode, decalerPeriode(periode, date, 1))}
        scroll={false}
        aria-label={NAVIGATION[periode].suivant}
        className={buttonClasses({ variant: "fantome", size: "sm", className: "w-11 px-0" })}
      >
        <Icon name="chevronRight" />
      </Link>
    </div>
  );
  const selecteur = (largeur?: string) => (
    <Segmented label="Période" options={OPTIONS_PERIODE} value={periode} onValueChange={changerPeriode} className={largeur} />
  );

  const bandeau = !enLigne && (
    <BandeauHorsLigne misAJour={activite.dataUpdatedAt} sansDonnees="Les indicateurs s’afficheront au retour du réseau." />
  );
  const erreur = (
    <div className={PANNEAU}>
      {activite.error instanceof ApiError && activite.error.status === 403 ? (
        <ErrorState title="Accès réservé à l’administration" description="Votre compte ne permet pas de consulter les statistiques de la clinique." icon="lock" />
      ) : (
        <ErreurChargement
          titre="Impossible de charger la vue d’ensemble"
          prefixe="STA"
          erreur={activite.error}
          enCours={activite.isFetching}
          onReessayer={() => void activite.refetch()}
        />
      )}
    </div>
  );
  const periodeVide =
    stats && !enTransition && stats.total === 0 ? (
      <EmptyState
        title={dimancheJour ? "La clinique est fermée le dimanche" : "Aucun rendez-vous sur cette période"}
        description={dimancheJour ? "Choisissez un autre jour." : `Aucun rendez-vous ${periode === "jour" ? "ce jour-là" : periode === "semaine" ? "cette semaine-là" : "ce mois-là"}.`}
      />
    ) : null;
  const titreHistogramme = periode === "jour" ? "RDV par heure" : periode === "semaine" ? "RDV par jour" : "RDV par semaine";
  const histogramme = colonnes && (
    <Histogram
      titre={`${titreHistogramme}, ${formatPeriode(periode, plage, "court").toLowerCase()}`}
      enTeteColonne={periode === "jour" ? "Heure" : periode === "semaine" ? "Jour" : "Semaine"}
      colonnes={colonnes}
    />
  );
  const activiteMedecins = stats && !enTransition && (
    <BarList
      titre={`Activité par médecin, ${formatPeriode(periode, plage, "court").toLowerCase()}`}
      enTetes={{ libelle: "Médecin", valeur: "RDV", complement: "Annulés" }}
      formatComplement={(n) => `${n} annul.`}
      lignes={stats.parMedecin.map((m) => ({ cle: m.medecin.id, libelle: nomMedecin(m.medecin), valeur: m.total, complement: m.annules }))}
    />
  );
  const chargementActivite = <SkeletonList rows={5} label="Chargement de l’activité par médecin…" />;

  return (
    <main className="flex flex-col">
      {/* Mobile (M-Mobile 05) : en-tête blanc, puis période, tuiles, histogramme, activité par médecin (ajout hors planche), dernières actions. */}
      <div className="flex flex-col gap-3 px-[18px] pt-7 lg:hidden">
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-detail font-semibold text-texte-2">{formatPeriode(periode, plage, "court")}</p>
            <h1 className="mt-0.5 font-titre text-titre-ecran font-extrabold leading-tight">Vue d’ensemble</h1>
          </div>
          <Link href={ROUTE_COMPTE} aria-label="Mon compte" className="-m-0.5 flex size-11 shrink-0 items-center justify-center rounded-full">
            <Avatar nom={session.nomComplet} variante="profil" />
          </Link>
        </header>
        <div className="flex items-center gap-1">
          <div className="min-w-0 flex-1">{selecteur("w-full")}</div>
          {fleches}
        </div>
        {retourAujourdhui && <div className="-mt-1 flex justify-end">{retourAujourdhui}</div>}
        {bandeau}

        {erreurBloquante ? (
          erreur
        ) : (
          <div className={cn("flex flex-col gap-3", estompe)} aria-busy={enTransition || undefined}>
            {textes && stats ? (
              <div className="grid grid-cols-2 gap-2">
                <StatTile
                  taille="xl"
                  ton="structure"
                  className="col-span-2"
                  libelle={`RDV ${DE_LA_PERIODE[periode]}`}
                  valeur={stats.total}
                  detail={dimancheJour ? FERME : textes.evolutionMobile}
                />
                <StatTile taille="lg" ton="danger-pale" libelle="Taux d’annulation" valeur={textes.taux} detail={textes.annulesMobile} />
                <StatTile taille="lg" ton="accent-pale" libelle="Médecins actifs" valeur={textes.medecins} detail={<TexteAbrege {...textes.medecinsMobile} />} />
              </div>
            ) : (
              <ChargementTuilesMobile />
            )}

            <section aria-labelledby="titre-histogramme-mobile" className={PANNEAU_MOBILE}>
              <h2 id="titre-histogramme-mobile" className="mb-2 font-bold">
                {titreHistogramme}
              </h2>
              {periodeVide ?? histogramme ?? <Skeleton className="h-[140px] rounded-2xl" />}
            </section>

            {/* Ajout hors planche M-Mobile 05, à la demande du client. Masquée si la période est vide, comme sur ordinateur. */}
            {!periodeVide && (
              <section aria-labelledby="titre-activite-mobile" className={PANNEAU_MOBILE}>
                <h2 id="titre-activite-mobile" className="mb-2 font-bold">
                  Activité par médecin
                </h2>
                {activiteMedecins || chargementActivite}
              </section>
            )}
          </div>
        )}

        <section aria-labelledby="titre-journal-mobile">
          <div className="flex items-center justify-between">
            <h2 id="titre-journal-mobile" className="font-titre text-titre-section font-bold">
              Dernières actions
            </h2>
            <Link href={JOURNAL} className="inline-flex min-h-11 items-center text-corps font-bold text-action underline">
              Journal
            </Link>
          </div>
          <DernieresActions requete={journal} disposition="compacte" taille={TAILLE_JOURNAL_MOBILE} />
        </section>
      </div>

      {/* Ordinateur (AD-Bureau). */}
      <div className="mx-auto hidden w-full max-w-7xl flex-col gap-[22px] px-10 pb-10 pt-9 lg:flex">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-corps font-semibold text-texte-2">{formatPeriode(periode, plage)}</p>
            <h1 className="mt-1 font-titre text-titre-page font-extrabold leading-none">Vue d’ensemble</h1>
          </div>
          <div className="flex items-center gap-2">
            {retourAujourdhui}
            {fleches}
            {selecteur()}
          </div>
        </header>
        {bandeau}

        {erreurBloquante ? (
          erreur
        ) : (
          <div className={cn("flex flex-col gap-[22px]", estompe)} aria-busy={enTransition || undefined}>
            {textes && stats ? (
              <div className="flex flex-wrap gap-3.5">
                <StatTile
                  taille="xl"
                  ton="structure"
                  className="flex-[2_1_280px]"
                  libelle={`RDV ${DE_LA_PERIODE[periode]}`}
                  valeur={stats.total}
                  complement={dimancheJour ? undefined : textes.evolution}
                  detail={dimancheJour ? FERME : textes.repartition}
                />
                <StatTile taille="lg" ton="danger-pale" className="flex-[1_1_200px]" libelle="Taux d’annulation" valeur={textes.taux} detail={textes.objectif} />
                <StatTile taille="lg" ton="accent-pale" className="flex-[1_1_200px]" libelle="Médecins actifs" valeur={textes.medecins} detail={<TexteAbrege {...textes.medecinsBureau} />} />
                <StatTile
                  taille="lg"
                  ton="surface"
                  className="flex-[1_1_200px]"
                  libelle="Nouveaux patients"
                  valeur={stats.nouveauxPatients}
                  detail={textes.nouveauxPatients}
                />
              </div>
            ) : (
              <ChargementTuilesBureau />
            )}

            {periodeVide ? (
              <div className={PANNEAU}>{periodeVide}</div>
            ) : (
              <div className="flex flex-wrap gap-5">
                <section aria-labelledby="titre-histogramme" className={cn(PANNEAU, "min-w-0 flex-[1_1_420px]")}>
                  <h2 id="titre-histogramme" className="mb-3.5 font-titre text-titre-section font-bold">
                    {titreHistogramme}
                  </h2>
                  {histogramme ?? <Skeleton className="h-[210px] rounded-2xl" />}
                </section>
                <section aria-labelledby="titre-activite" className={cn(PANNEAU, "min-w-0 flex-[1_1_360px]")}>
                  <h2 id="titre-activite" className="mb-2 font-titre text-titre-section font-bold">
                    Activité par médecin
                  </h2>
                  {activiteMedecins || chargementActivite}
                </section>
              </div>
            )}
          </div>
        )}

        <section aria-labelledby="titre-journal">
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <h2 id="titre-journal" className="font-titre text-titre-section font-bold leading-normal">
              Dernières actions du journal
            </h2>
            <Link href={JOURNAL} className="font-bold text-action underline">
              Ouvrir le journal d’audit
            </Link>
          </div>
          <div className="overflow-x-auto">
            <div className="min-w-[760px]">
              <DernieresActions requete={journal} disposition="colonnes" taille={TAILLE_JOURNAL} />
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* Textes et données dérivées                                          */
/* ------------------------------------------------------------------ */

/**
 * Texte abrégé à l'écran, complet pour les lecteurs d'écran (motif d'inactivité entier, nom complet).
 * Le texte visible tient sur une ligne : un motif long sans « jusqu’ » est tronqué.
 */
function TexteAbrege({ visible, complet }: { visible: string; complet: string }) {
  if (visible === complet) return visible;
  return (
    <>
      <span aria-hidden="true" className="block truncate">
        {visible}
      </span>
      <span className="sr-only">{complet}</span>
    </>
  );
}

/** Textes des tuiles, selon les définitions de docs/api/regles-statistiques.md (§ 3). */
function construireTextes(s: StatistiquesActivite, periode: Periode, aujourdhui: string, enCours: boolean) {
  const comparaison = formatPeriodeComparaison(periode, s.periodePrecedente);
  const evo = evolution(s, periode, aujourdhui);
  const referenceMobile =
    periode === "jour" ? `au ${formatPeriodeComparaison("jour", s.periodePrecedente).split(" ")[0]} précédent` : periode === "semaine" ? "à la semaine précédente" : "au mois précédent";
  const aucun = periode === "jour" ? `aucun RDV le ${comparaison}` : periode === "semaine" ? `aucun RDV ${comparaison}` : `aucun RDV en ${comparaison}`;
  const [evolutionBureau, evolutionMobile] =
    evo.etat === "variation"
      ? [`${formatVariation(evo.valeur)} vs ${comparaison}`, `${formatVariation(evo.valeur)} par rapport ${referenceMobile}`]
      : evo.etat === "aucun-precedent"
        ? [aucun, aucun.charAt(0).toUpperCase() + aucun.slice(1)]
        : evo.etat === "mois-en-cours"
          ? ["Mois en cours", "Mois en cours"]
          : ["Mois à venir", "Mois à venir"];

  const { Honore, Annule, Absent, Planifie } = s.parStatut;
  const parties = [formatCompte(Honore, "honoré"), formatCompte(Annule, "annulé"), formatCompte(Absent, "absent"), `${Planifie - s.aRenseigner} à venir`];
  if (s.aRenseigner > 0) parties.push(`${s.aRenseigner} à renseigner`);

  const taux = tauxAnnulation(s);
  const objectif = `Objectif : sous ${formatPourcentage(OBJECTIF_TAUX_ANNULATION, 0)}`;

  const { inactifs } = s.medecins;
  const premier = inactifs[0];
  /*
   * Médecins actifs (maquettes AD-Bureau, M-Mobile) : « Dr Ehui Clarisse en congé » (« Dr Ehui en congé » sur mobile),
   * « Dr Ehui Clarisse et 1 autre » s'il y en a plusieurs. Le motif affiché est abrégé (`motifCourt`) ;
   * les lecteurs d'écran lisent le nom complet et le motif entier.
   */
  const textesMedecins = (nomAffiche: string): { visible: string; complet: string } => {
    if (!premier) return { visible: "Tous en activité", complet: "Tous en activité" };
    const nomComplet = nomMedecin(premier.medecin);
    if (inactifs.length > 1) {
      const autres = ` et ${formatCompte(inactifs.length - 1, "autre")}`;
      return { visible: `${nomAffiche}${autres}`, complet: `${nomComplet}${autres}` };
    }
    if (!premier.motif) return { visible: `${nomAffiche} inactif`, complet: `${nomComplet} inactif` };
    return {
      visible: `${nomAffiche} ${motifCourt(premier.motif)}`,
      complet: `${nomComplet}, ${premier.motif.charAt(0).toLowerCase()}${premier.motif.slice(1)}`,
    };
  };

  const nouveaux = enCours
    ? PERIODE_EN_COURS[periode]
    : periode === "jour"
      ? `le ${formatJourMois(s.du)}`
      : periode === "semaine"
        ? formatPeriodeComparaison("semaine", s)
        : `en ${formatPeriodeComparaison("mois", s)}`;

  return {
    evolution: evolutionBureau,
    evolutionMobile,
    repartition: s.total > 0 ? `dont ${parties.join(", ")}` : "Aucun rendez-vous",
    taux: taux === null ? "—" : formatPourcentage(taux),
    objectif: objectifDepasse(taux) ? `${objectif} · dépassé` : objectif,
    annulesMobile: formatCompte(Annule, "RDV annulé", "RDV annulés"),
    medecins: `${s.medecins.actifs} / ${s.medecins.total}`,
    medecinsBureau: textesMedecins(premier ? nomMedecin(premier.medecin) : ""),
    medecinsMobile: textesMedecins(premier ? `Dr ${premier.medecin.nom}` : ""),
    nouveauxPatients: nouveaux,
  };
}

/**
 * Colonnes de l'histogramme : par heure (Jour), par jour (Semaine), par semaine ISO (Mois).
 * Mise en avant : l'heure en cours, aujourd'hui, la semaine en cours.
 */
function colonnesHistogramme(s: StatistiquesActivite, periode: Periode, aujourdhui: string, heureEnCours: string): ColonneHistogramme[] {
  if (periode === "jour") {
    const estAujourdhui = s.du === aujourdhui;
    return (s.parHeure ?? []).map(({ heure, total }) => {
      const b = formatBarreHeure(heure);
      const enAvant = estAujourdhui && heure.slice(0, 2) === heureEnCours;
      return { cle: heure, libelle: b.libelle, libelleCourt: b.court, libelleLong: enAvant ? `${b.long} (heure en cours)` : b.long, valeur: total, misEnAvant: enAvant };
    });
  }
  if (periode === "semaine") {
    return s.parJour.map(({ jour, total }) => {
      const b = formatBarreJour(jour);
      const enAvant = jour === aujourdhui;
      return { cle: jour, libelle: b.libelle, libelleCourt: b.court, libelleLong: enAvant ? `${b.long} (aujourd’hui)` : b.long, valeur: total, misEnAvant: enAvant };
    });
  }
  return regrouperParSemaine(s.parJour).map(({ numero, lundi, du, au, total }) => {
    const b = formatBarreSemaine(numero, du, au);
    const enAvant = lundi <= aujourdhui && aujourdhui < ajouterJours(lundi, 7);
    return { cle: lundi, libelle: b.libelle, libelleLong: enAvant ? `${b.long} (semaine en cours)` : b.long, valeur: total, misEnAvant: enAvant };
  });
}

/* ------------------------------------------------------------------ */
/* Blocs                                                               */
/* ------------------------------------------------------------------ */

function DernieresActions({
  requete,
  disposition,
  taille,
}: {
  requete: UseQueryResult<PageResult<AuditEntry>>;
  disposition: "colonnes" | "compacte";
  taille: number;
}) {
  if (requete.isError && !requete.data) {
    return (
      <div className={PANNEAU}>
        <ErreurChargement
          titre="Impossible de charger le journal"
          prefixe="AUD"
          erreur={requete.error}
          enCours={requete.isFetching}
          onReessayer={() => void requete.refetch()}
        />
      </div>
    );
  }
  if (!requete.data) return <SkeletonList rows={disposition === "colonnes" ? 4 : 3} label="Chargement des dernières actions…" />;
  const entrees = requete.data.items.slice(0, taille);
  if (entrees.length === 0) return <p className="border-t border-lin py-4 text-corps text-texte-2">Aucune action enregistrée pour l’instant.</p>;
  return (
    <ul>
      {entrees.map((e) => (
        <li key={e.id}>
          <AuditRow entry={e} disposition={disposition} href={lienEntree(e.id)} />
        </li>
      ))}
    </ul>
  );
}

/** Chargement (E-Etats) : emplacement des 4 tuiles d'ordinateur. */
function ChargementTuilesBureau() {
  return (
    <div aria-busy="true" className="flex flex-wrap gap-3.5">
      <span className="sr-only">Chargement de la vue d’ensemble…</span>
      <Skeleton className="h-[150px] flex-[2_1_280px] rounded-panneau" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-[150px] flex-[1_1_200px] rounded-panneau" />
      ))}
    </div>
  );
}

/** Chargement (E-Etats) : emplacement des 3 tuiles mobiles. */
function ChargementTuilesMobile() {
  return (
    <div aria-busy="true" className="grid grid-cols-2 gap-2">
      <span className="sr-only">Chargement de la vue d’ensemble…</span>
      <Skeleton className="col-span-2 h-[124px] rounded-bloc" />
      <Skeleton className="h-[104px] rounded-bloc" />
      <Skeleton className="h-[104px] rounded-bloc" />
    </div>
  );
}

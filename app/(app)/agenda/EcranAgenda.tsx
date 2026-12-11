"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef } from "react";
import { Icon } from "@/components/icons/Icon";
import { useAujourdhui, useMaintenant } from "@/components/horloge/HorlogeProvider";
import { DayStrip } from "@/components/rdv/DayStrip";
import { useSession } from "@/components/session/SessionProvider";
import { buttonClasses } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { EmptyState, ErrorState, SkeletonList } from "@/components/ui/States";
import {
  VUES_AGENDA,
  VUE_AGENDA_DEFAUT,
  VUE_AGENDA_LIBELLES,
  compterLibres,
  construireJourAgenda,
  construireSemaineAgenda,
  lienAgenda,
  type EtatAgenda,
  type VueAgenda,
} from "@/lib/agenda";
import { cn } from "@/lib/cn";
import { formatMois, formatPeriode, nomMedecin } from "@/lib/format";
import { ajouterJours, jourDeSemaine, numeroSemaine, plageSemaine } from "@/lib/horloge";
import { decalerPeriode } from "@/lib/periodes";
import { lienReprogrammation } from "@/lib/prise-rdv";
import { prochainsCreneauxLibres } from "@/lib/regles-creneau";
import { refusReprogrammation } from "@/lib/regles-rdv";
import { useEnLigne } from "@/lib/query/en-ligne";
import { requetes } from "@/lib/query/requetes";
import type { RendezVous } from "@/lib/types";
import { PANNEAU, BandeauHorsLigne, ErreurChargement, useSignalerEchecActualisation } from "../_accueil/communs";
import { DetailRendezVous } from "../_accueil/DetailRendezVous";
import { useActionsRdv } from "../_accueil/useActionsRdv";
import { useNoterArrivee } from "../_accueil/useNoterArrivee";
import { FiltreMedecins } from "./FiltreMedecins";
import { GrilleSemaine, ListeJour, SemaineMobile, resumeAgenda } from "./ListesAgenda";
import { BoutonArrivee, PanneauRendezVous, type Reprogrammation } from "./PanneauRendezVous";

/*
 * Agenda, vues jour et semaine (C-Bureau-Agenda, BL-Agenda, C-Mobile 03, E-Etats).
 * État dans l'URL : `?date=&vue=&medecin=&rdv=`. Une seule requête par semaine (lundi → samedi) et par médecin :
 * changer de jour dans la semaine ne recharge rien.
 * - Secrétaire, Admin : tous les médecins, filtre par médecin, créneaux libres menant à la prise de RDV,
 *   « Patient arrivé » dans le détail.
 * - Médecin : son seul agenda (le serveur ne renvoie que ses RDV et sa fiche), créneaux libres non réservables.
 * Mobile (< 1024 px) : vue jour en liste avec barre de jours et balayage, vue semaine en jours empilés,
 * détail plein écran (`?rdv`). Ordinateur : liste (jour) ou grille (semaine), détail dans un panneau à droite.
 */

const OPTIONS_VUE = VUES_AGENDA.map((v) => ({ value: v, label: VUE_AGENDA_LIBELLES[v] }));
const NAVIGATION: Record<VueAgenda, { precedent: string; suivant: string }> = {
  jour: { precedent: "Jour précédent", suivant: "Jour suivant" },
  semaine: { precedent: "Semaine précédente", suivant: "Semaine suivante" },
};
/** Balayage horizontal minimal (px) pour changer de jour sur mobile. */
const SEUIL_BALAYAGE = 60;

export function EcranAgenda({
  date: dateUrl,
  vue: vueUrl,
  medecin: medecinUrl,
  rdv: rdvId,
}: {
  date: string | null;
  vue: VueAgenda | null;
  medecin: string | null;
  rdv: string | null;
}) {
  const router = useRouter();
  const session = useSession();
  const aujourdhui = useAujourdhui();
  const maintenant = useMaintenant();
  const enLigne = useEnLigne();
  const actions = useActionsRdv();
  const noterArrivee = useNoterArrivee();

  const estMedecin = session.role === "Medecin";
  const date = dateUrl ?? aujourdhui;
  const vue = vueUrl ?? VUE_AGENDA_DEFAUT;
  // Le médecin ne voit que son agenda : un `medecin` dans l'URL est ignoré (le serveur filtre de toute façon).
  const medecinId = estMedecin ? null : medecinUrl;
  const etat: EtatAgenda = { date, vue, medecin: medecinId, rdv: rdvId };
  const semaine = plageSemaine(date);
  const dimanche = jourDeSemaine(date) === 7;

  const rdvs = useQuery(requetes.rendezVous({ du: semaine.du, au: semaine.au, medecinId }));
  const medecins = useQuery(requetes.medecins());
  useSignalerEchecActualisation(rdvs);

  const fiches = medecins.data;
  const actifs = useMemo(() => (fiches ?? []).filter((m) => m.actif), [fiches]);
  // Médecins dont on affiche les horaires (créneaux libres, pauses) : sa fiche pour le médecin,
  // le médecin choisi (même inactif), sinon tous les médecins actifs.
  const affiches = useMemo(() => {
    if (!fiches) return [];
    if (estMedecin) return fiches;
    return medecinId ? fiches.filter((m) => m.id === medecinId) : fiches.filter((m) => m.actif);
  }, [fiches, estMedecin, medecinId]);
  const nomsMedecins = useMemo(() => new Map((fiches ?? []).map((m) => [m.id, nomMedecin(m)])), [fiches]);
  const medecinInconnu = !!medecinId && !!fiches && affiches.length === 0;

  // Sans les fiches (erreur), l'agenda montre quand même les RDV, sans créneaux libres ni pauses.
  const pret = rdvs.data !== undefined && !medecins.isPending;
  const donnees = pret ? rdvs.data : null;
  const grille = useMemo(() => (donnees ? construireSemaineAgenda(donnees, affiches, semaine.du) : null), [donnees, affiches, semaine.du]);
  const joursSemaine = useMemo(
    () => (donnees ? Array.from({ length: 6 }, (_, i) => construireJourAgenda(donnees, affiches, ajouterJours(semaine.du, i), maintenant)) : null),
    [donnees, affiches, semaine.du, maintenant],
  );
  const journee = useMemo(
    () => (donnees ? (joursSemaine?.find((j) => j.jour === date) ?? construireJourAgenda(donnees, affiches, date, maintenant)) : null),
    [donnees, joursSemaine, affiches, date, maintenant],
  );
  const choisi = rdvId ? (rdvs.data?.find((r) => r.id === rdvId) ?? null) : null;

  const erreurBloquante = rdvs.isError && !rdvs.data;
  const avecMedecin = !estMedecin && !medecinId;
  const estompe = !enLigne && "opacity-60";

  const aller = (modif: Partial<EtatAgenda>) => router.replace(lienAgenda({ ...etat, ...modif }), { scroll: false });
  const lien = (modif: Partial<EtatAgenda>) => lienAgenda({ ...etat, ...modif });
  const lienRdv = (id: string) => lien({ rdv: id });
  const lienJour = (jour: string) => lien({ date: jour, vue: "jour", rdv: null });
  const surAujourdhui = vue === "jour" ? date === aujourdhui : semaine.du <= aujourdhui && aujourdhui <= semaine.au;
  const commun = { maintenant, peutReserver: !estMedecin, lienRdv, nomsMedecins, lienRetour: lien({ rdv: null }) };

  /**
   * « Reprogrammer » (Secrétaire, Admin) : RDV encore déplaçable (`refusReprogrammation`), assistant de prise de RDV
   * à l'étape créneau, et les 3 prochains créneaux libres du même médecin dans la semaine affichée.
   */
  const reprogrammation = (rdv: RendezVous): Reprogrammation | null => {
    if (estMedecin || refusReprogrammation(rdv, maintenant) !== null) return null;
    const retour = lien({ rdv: rdv.id });
    const fiche = fiches?.find((m) => m.id === rdv.medecin.id);
    const proposes = fiche && rdvs.data ? prochainsCreneauxLibres(fiche, maintenant.toISOString(), rdvs.data, maintenant, { au: semaine.au }) : [];
    return {
      lien: lienReprogrammation(rdv.id, { retour }),
      proposes: proposes.map((c) => ({ debut: c.debut, href: lienReprogrammation(rdv.id, { debut: c.debut, retour }) })),
    };
  };

  const resume =
    vue === "jour"
      ? journee && resumeAgenda(journee.rdvs.length, compterLibres(journee.libres))
      : grille &&
        resumeAgenda(
          grille.jours.reduce((n, j) => n + j.nombreRdv, 0),
          grille.jours.reduce((n, j) => n + j.nombreLibres, 0),
        );
  const nomFiltre = medecinId ? nomsMedecins.get(medecinId) : null;

  /* ----------------------------- États ----------------------------- */

  const erreur = (
    <div className={PANNEAU}>
      <ErreurChargement titre="Impossible de charger l’agenda" prefixe="AGD" erreur={rdvs.error} enCours={rdvs.isFetching} onReessayer={() => void rdvs.refetch()} />
    </div>
  );
  const inconnu = (
    <div className={PANNEAU}>
      <ErrorState
        title="Médecin introuvable"
        description="Ce médecin n’existe pas ou n’est plus dans la liste."
        icon="stethoscope"
        action={
          <Link href={lien({ medecin: null, rdv: null })} className={buttonClasses({ variant: "secondaire" })}>
            Voir tous les médecins
          </Link>
        }
      />
    </div>
  );
  const fermeDimanche = (
    <EmptyState
      title="Clinique fermée le dimanche"
      description="Aucune consultation n’a lieu ce jour-là."
      action={
        <Link href={lien({ date: ajouterJours(date, 1), rdv: null })} scroll={false} className={buttonClasses({ variant: "secondaire" })}>
          Voir lundi
        </Link>
      }
    />
  );
  const sansConsultation = (
    <EmptyState
      title="Aucune consultation ce jour"
      description={
        estMedecin
          ? "Vous ne consultez pas ce jour-là."
          : nomFiltre
            ? `${nomFiltre} ne consulte pas ce jour-là.`
            : "Aucun médecin ne consulte ce jour-là."
      }
    />
  );

  /** Contenu de la vue jour (liste), états compris. */
  function contenuJour(disposition: "carte" | "colonnes") {
    if (dimanche) return fermeDimanche;
    if (!journee) return <SkeletonList rows={disposition === "carte" ? 6 : 8} label="Chargement de l’agenda…" />;
    if (journee.elements.length === 0) return sansConsultation;
    return (
      <ListeJour
        jour={journee}
        disposition={disposition}
        avecMedecin={avecMedecin}
        selectionId={disposition === "colonnes" ? rdvId : null}
        {...commun}
      />
    );
  }

  /* ----------------------------- Mobile ----------------------------- */

  const balayage = useRef<{ x: number; y: number } | null>(null);
  const changerJourParBalayage = (x: number, y: number) => {
    const depart = balayage.current;
    balayage.current = null;
    if (!depart) return;
    const dx = x - depart.x;
    const dy = y - depart.y;
    if (Math.abs(dx) < SEUIL_BALAYAGE || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
    aller({ date: decalerPeriode("jour", date, dx < 0 ? 1 : -1), rdv: null });
  };

  const jours = Array.from({ length: 6 }, (_, i) => {
    const jour = ajouterJours(semaine.du, i);
    return { date: jour, count: joursSemaine?.[i].rdvs.length };
  });

  const navigationMobile = (
    <div className="flex items-center gap-1">
      <Link
        href={lien({ date: decalerPeriode("semaine", date, -1), rdv: null })}
        scroll={false}
        aria-label="Semaine précédente"
        className={buttonClasses({ variant: "fantome", size: "sm", className: "w-11 shrink-0 px-0" })}
      >
        <Icon name="chevronLeft" />
      </Link>
      <p className="min-w-0 flex-1 text-center text-corps font-semibold text-texte-2">{formatPeriode("semaine", semaine, "court")}</p>
      <Link
        href={lien({ date: decalerPeriode("semaine", date, 1), rdv: null })}
        scroll={false}
        aria-label="Semaine suivante"
        className={buttonClasses({ variant: "fantome", size: "sm", className: "w-11 shrink-0 px-0" })}
      >
        <Icon name="chevronRight" />
      </Link>
    </div>
  );

  const reprogrammable = (rdv: RendezVous) => !estMedecin && refusReprogrammation(rdv, maintenant) === null;

  const detailMobile = (rdv: RendezVous) => (
    <DetailRendezVous
      rdv={rdv}
      maintenant={maintenant}
      actions={actions}
      retour={{ href: lien({ rdv: null }), libelle: "Agenda" }}
      avecMedecin={!estMedecin}
      arrivee={!estMedecin && <BoutonArrivee rdv={rdv} aujourdhui={aujourdhui} onArrivee={noterArrivee} />}
      onReprogrammer={reprogrammable(rdv) ? () => router.push(lienReprogrammation(rdv.id, { retour: lien({ rdv: rdv.id }) })) : undefined}
    />
  );

  const rdvIntrouvable = (
    <ErrorState
      title="Ce rendez-vous n’est pas dans cet agenda"
      description={
        estMedecin
          ? "Il a peut-être été déplacé, ou il concerne une autre semaine. Vous ne voyez que vos propres patients et rendez-vous."
          : "Il a peut-être été déplacé, ou il concerne une autre semaine ou un autre médecin."
      }
      icon="calendar"
      action={
        <Link href={lien({ rdv: null })} scroll={false} className={buttonClasses({ variant: "secondaire" })}>
          Retour à l’agenda
        </Link>
      }
    />
  );

  return (
    <main className="flex flex-col">
      {/* Mobile (C-Mobile 03). */}
      <div className="lg:hidden">
        {rdvId ? (
          <div className="flex flex-col gap-3.5 pt-4">
            {!enLigne && (
              <div className="px-4">
                <BandeauHorsLigne misAJour={rdvs.dataUpdatedAt} />
              </div>
            )}
            {erreurBloquante ? (
              <div className="px-4">{erreur}</div>
            ) : !rdvs.data ? (
              <div className="px-5">
                <SkeletonList rows={4} label="Chargement du rendez-vous…" />
              </div>
            ) : choisi ? (
              <div className={cn(estompe)}>{detailMobile(choisi)}</div>
            ) : (
              <div className="px-4">
                <div className={PANNEAU}>{rdvIntrouvable}</div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3 px-4 pt-6">
            <header className="flex items-center justify-between gap-3">
              <h1 className="font-titre text-titre-ecran font-extrabold tracking-tight">{formatMois(date)}</h1>
              <Segmented label="Vue" options={OPTIONS_VUE} value={vue} onValueChange={(v) => aller({ vue: v })} className="shrink-0" />
            </header>
            {navigationMobile}
            {vue === "jour" && <DayStrip days={jours} value={date} onValueChange={(d) => aller({ date: d, rdv: null })} />}
            {!estMedecin && actifs.length > 0 && (
              <FiltreMedecins medecins={actifs} valeur={medecinId} onValueChange={(id) => aller({ medecin: id, rdv: null })} disposition="court" />
            )}
            {!surAujourdhui && (
              <Link href={lien({ date: aujourdhui, rdv: null })} scroll={false} className={buttonClasses({ variant: "contour", size: "sm", className: "self-start" })}>
                Aujourd’hui
              </Link>
            )}
            {!enLigne && <BandeauHorsLigne misAJour={rdvs.dataUpdatedAt} />}

            {erreurBloquante ? (
              erreur
            ) : medecinInconnu ? (
              inconnu
            ) : vue === "jour" ? (
              <section
                aria-label={`Agenda du ${formatPeriode("jour", { du: date, au: date }, "court")}`}
                className={cn("flex flex-col gap-2", estompe)}
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  balayage.current = { x: t.clientX, y: t.clientY };
                }}
                onTouchEnd={(e) => {
                  const t = e.changedTouches[0];
                  changerJourParBalayage(t.clientX, t.clientY);
                }}
              >
                {!dimanche && (
                  <p className="text-center text-detail text-texte-2">
                    {journee && resume ? `${resume} · ` : ""}Glissez à gauche ou à droite pour changer de jour
                  </p>
                )}
                {contenuJour("carte")}
              </section>
            ) : (
              <section aria-label={`Agenda de la ${formatPeriode("semaine", semaine, "court").toLowerCase()}`} className={cn(estompe)}>
                {grille && joursSemaine ? (
                  <SemaineMobile
                    semaine={grille}
                    jours={joursSemaine}
                    aujourdhui={aujourdhui}
                    avecMedecin={avecMedecin}
                    lienJour={lienJour}
                    lienRdv={lienRdv}
                  />
                ) : (
                  <SkeletonList rows={6} label="Chargement de l’agenda…" />
                )}
              </section>
            )}
          </div>
        )}
      </div>

      {/* Ordinateur (C-Bureau-Agenda, BL-Agenda). */}
      <div className="mx-auto hidden w-full max-w-[1400px] flex-col gap-5 px-10 pb-10 pt-8 lg:flex">
        {!enLigne && <BandeauHorsLigne misAJour={rdvs.dataUpdatedAt} />}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href={lien({ date: decalerPeriode(vue, date, -1), rdv: null })}
              scroll={false}
              aria-label={NAVIGATION[vue].precedent}
              className={buttonClasses({ variant: "secondaire", size: "sm", className: "w-11 shrink-0 px-0" })}
            >
              <Icon name="chevronLeft" />
            </Link>
            <div className="min-w-0">
              <h1 className="font-titre text-titre-page font-extrabold">
                {formatPeriode(vue, vue === "jour" ? { du: date, au: date } : semaine, "court")}
              </h1>
              <p className="text-corps text-texte-2">
                {vue === "semaine" && `Semaine ${numeroSemaine(semaine.du)}`}
                {vue === "semaine" && resume && " · "}
                {resume}
                {nomFiltre && ` · ${nomFiltre}`}
              </p>
            </div>
            <Link
              href={lien({ date: decalerPeriode(vue, date, 1), rdv: null })}
              scroll={false}
              aria-label={NAVIGATION[vue].suivant}
              className={buttonClasses({ variant: "secondaire", size: "sm", className: "w-11 shrink-0 px-0" })}
            >
              <Icon name="chevronRight" />
            </Link>
          </div>
          <div className="flex items-center gap-3">
            {!surAujourdhui && (
              <Link href={lien({ date: aujourdhui, rdv: null })} scroll={false} className={buttonClasses({ variant: "contour", size: "sm" })}>
                Aujourd’hui
              </Link>
            )}
            <Segmented label="Vue" options={OPTIONS_VUE} value={vue} onValueChange={(v) => aller({ vue: v })} />
          </div>
        </header>
        {!estMedecin && actifs.length > 0 && (
          <FiltreMedecins medecins={actifs} valeur={medecinId} onValueChange={(id) => aller({ medecin: id, rdv: null })} disposition="long" />
        )}

        {erreurBloquante ? (
          erreur
        ) : medecinInconnu ? (
          inconnu
        ) : (
          <div className="flex flex-wrap items-start gap-6">
            <section
              aria-label="Agenda"
              className={cn("min-w-0 flex-[999_1_620px] rounded-panneau bg-surface p-4 shadow-[inset_0_0_0_1px_var(--filet)]", estompe)}
            >
              {vue === "jour" ? (
                <div className="p-2">{contenuJour("colonnes")}</div>
              ) : grille ? (
                <GrilleSemaine semaine={grille} aujourdhui={aujourdhui} selectionId={rdvId} lienJour={lienJour} {...commun} />
              ) : (
                <SkeletonList rows={8} label="Chargement de l’agenda…" />
              )}
            </section>
            {rdvId && (
              <div className={cn("min-w-0 flex-[1_1_300px]", estompe)}>
                {choisi ? (
                  <PanneauRendezVous
                    rdv={choisi}
                    maintenant={maintenant}
                    aujourdhui={aujourdhui}
                    actions={actions}
                    lienFermer={lien({ rdv: null })}
                    onArrivee={estMedecin ? undefined : noterArrivee}
                    reprogrammation={reprogrammation(choisi)}
                  />
                ) : rdvs.data ? (
                  <div className={PANNEAU}>{rdvIntrouvable}</div>
                ) : null}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

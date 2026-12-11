"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons/Icon";
import { useAujourdhui, useMaintenant } from "@/components/horloge/HorlogeProvider";
import { Button, buttonClasses } from "@/components/ui/Button";
import { ErrorState, Notice, SkeletonList } from "@/components/ui/States";
import { Stepper } from "@/components/ui/Stepper";
import { useToast } from "@/components/ui/Toast";
import { ROUTE_AGENDA, lienAgenda } from "@/lib/agenda";
import { cn } from "@/lib/cn";
import { formatHeure, formatJourCourt, formatJourDate, nomMedecin, nomPatient } from "@/lib/format";
import { jourIso } from "@/lib/horloge";
import {
  ETAPES_RDV,
  ETAPES_REPROGRAMMATION,
  ETAPE_LIBELLES,
  ETAPE_SUITE,
  erreurMotif,
  erreurPrecisions,
  etapeEffective,
  etapePrecedente,
  etapeSuivante,
  lienPriseRdv,
  retourApresEnregistrement,
  retourOuAccueil,
  type Completude,
  type EtapeRdv,
  type EtatPriseRdv,
} from "@/lib/prise-rdv";
import { useEnLigne } from "@/lib/query/en-ligne";
import { useCreerRendezVous, useReprogrammerRdv } from "@/lib/query/mutations";
import { requetes } from "@/lib/query/requetes";
import { finCreneau, refusCreneau } from "@/lib/regles-creneau";
import { MESSAGES_REFUS, refusReprogrammation } from "@/lib/regles-rdv";
import type { PatientResume, RendezVous } from "@/lib/types";
import { ErreurChargement, PANNEAU } from "../../_accueil/communs";
import { EtapeCreneau, EtapeMedecin, EtapeMotif, EtapePatient, resumePatient } from "./EtapesPriseRdv";
import { BlocEchec, RecapitulatifConfirmation, RecapitulatifLateral, echecDe, type Echec } from "./RecapitulatifRdv";

/*
 * Prise de RDV (R-Mobile, R-Bureau, BL-PriseRdv, E-Etats) : assistant en 5 étapes, Secrétaire et Admin.
 * - État de la saisie dans un `useReducer` ; l'étape affichée, le patient, le médecin et le créneau dans l'URL
 *   (`lib/prise-rdv.ts`) : « Précédent » du navigateur revient à l'étape d'avant, un rechargement garde les choix
 *   (sauf le motif). Pré-remplissage : `?patient=` (fiche patient), `?medecin=&debut=` (créneau libre de l'agenda).
 * - Mêmes règles de créneau que le serveur (`lib/regles-creneau.ts`) ; le serveur revérifie à la confirmation
 *   (409 créneau pris avec propositions, 409 patient déjà attendu, 422 créneau impossible) et la saisie est conservée.
 * - `?rdv=<id>` : reprogrammation du RDV (même médecin), étapes « Date et créneau » puis « Confirmation ».
 * - Après l'enregistrement : toast, RDV invalidés, retour à la page d'origine (`?retour=`, tableau de bord par défaut).
 */

/** Marge basse du contenu sur mobile : place du bouton d'action collé au-dessus de la barre d'onglets. */
const ESPACE_ACTION = "pb-[84px] lg:pb-0";

type Question = { titre: string; sousTitre?: ReactNode };

type Action = { libelle: string; onClick: () => void; desactive?: boolean; enCours?: boolean; libelleEnCours?: string };

/**
 * Cadre commun : en-têtes mobile (« Retour », « Annuler ») et ordinateur (titre, « Abandonner »), `Stepper`, question
 * de l'étape, contenu, récapitulatif à droite (ordinateur), action principale (bas de l'écran sur mobile, pied du
 * panneau sur ordinateur).
 */
function CadreAssistant({
  titre,
  etapes,
  courante,
  question,
  lienAbandon,
  onRetour,
  action,
  horsLigne,
  recap,
  children,
}: {
  titre: string;
  etapes: { label: string; value?: string }[];
  courante: number;
  question: Question;
  lienAbandon: string;
  /** Étape précédente ; absent sur la première étape (« Retour » ramène alors à la page d'origine). */
  onRetour?: () => void;
  action: Action | null;
  horsLigne: boolean;
  recap: ReactNode;
  children: ReactNode;
}) {
  const titreEtape = useRef<HTMLHeadingElement>(null);
  const premiere = useRef(true);
  // Changement d'étape : le focus va au titre de l'étape (lecteurs d'écran, clavier).
  useEffect(() => {
    if (premiere.current) {
      premiere.current = false;
      return;
    }
    titreEtape.current?.focus();
  }, [courante]);

  const retourMobile = onRetour ? (
    <button type="button" onClick={onRetour} className="-ml-1 inline-flex h-11 items-center gap-1 font-bold text-encre">
      <Icon name="chevronLeft" size={18} strokeWidth={2.2} />
      Retour
    </button>
  ) : (
    <Link href={lienAbandon} className="-ml-1 inline-flex h-11 items-center gap-1 font-bold text-encre">
      <Icon name="chevronLeft" size={18} strokeWidth={2.2} />
      Retour
    </Link>
  );
  const bouton = (taille: "md" | "lg", plein: boolean) =>
    action && (
      <Button
        size={taille}
        fullWidth={plein}
        disabled={action.desactive}
        loading={action.enCours}
        loadingLabel={action.libelleEnCours}
        onClick={action.onClick}
      >
        {action.libelle}
      </Button>
    );

  return (
    <main className={cn("flex flex-col", ESPACE_ACTION)}>
      <div className="flex items-center justify-between gap-2 px-4 pt-3 lg:hidden">
        {retourMobile}
        <Link href={lienAbandon} className="inline-flex h-11 items-center font-bold text-action">
          Annuler
        </Link>
      </div>

      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 px-4 pt-2 lg:px-10 lg:pt-8">
        <header className="flex items-end justify-between gap-4">
          <h1 className="sr-only font-titre text-titre-page font-extrabold lg:not-sr-only">{titre}</h1>
          {/* Enveloppe : `buttonClasses` pose `inline-flex`, qui l'emporterait sur `hidden`. */}
          <div className="hidden lg:block">
            <Link href={lienAbandon} className={buttonClasses({ variant: "secondaire" })}>
              Abandonner
            </Link>
          </div>
        </header>

        <Stepper steps={etapes} current={courante} />

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section aria-labelledby="titre-etape" className={cn("flex min-w-0 flex-col gap-5", "lg:rounded-panneau lg:bg-surface lg:p-[26px] lg:shadow-[inset_0_0_0_1px_var(--filet)]", !recap && "lg:col-span-2")}>
            <div>
              <h2 id="titre-etape" ref={titreEtape} tabIndex={-1} className="font-titre text-titre-ecran font-extrabold outline-none lg:text-titre-section">
                {question.titre}
              </h2>
              {question.sousTitre && <p className="mt-1 break-words text-corps text-texte-2">{question.sousTitre}</p>}
            </div>
            {horsLigne && (
              <Notice ton="hors-ligne" titre="Hors connexion.">
                Votre saisie est conservée ; vous pourrez confirmer au retour du réseau.
              </Notice>
            )}
            {children}
            {(onRetour || action) && (
              <div className="hidden items-center justify-between gap-3 border-t border-filet pt-5 lg:flex">
                {onRetour ? (
                  <Button variant="secondaire" icon={<Icon name="chevronLeft" strokeWidth={2.2} />} onClick={onRetour}>
                    Retour
                  </Button>
                ) : (
                  <span />
                )}
                {bouton("md", false)}
              </div>
            )}
          </section>
          {recap && <div className="hidden lg:block">{recap}</div>}
        </div>
      </div>

      {/* Fond opaque sous le bouton : désactivé (opacité réduite), il ne laisse pas voir le contenu qui défile. */}
      {action && (
        <div className="fixed inset-x-4 bottom-[calc(var(--tabbar-encombrement)+12px)] z-30 rounded-bouton bg-fond lg:hidden">{bouton("lg", true)}</div>
      )}
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* Création                                                            */
/* ------------------------------------------------------------------ */

type Saisie = {
  patientId: string | null;
  /** Patient choisi dans la liste ; `null` s'il vient de l'URL (lu alors par sa fiche). */
  patient: PatientResume | null;
  medecinId: string | null;
  debut: string | null;
  motif: string;
  precisions: string;
  rappelSms: boolean;
};

type ActionSaisie =
  | { type: "patient"; patient: PatientResume }
  | { type: "medecin"; id: string; garderDebut: boolean }
  | { type: "creneau"; debut: string }
  | { type: "motif"; motif: string }
  | { type: "precisions"; precisions: string }
  | { type: "rappelSms"; rappelSms: boolean };

function saisieInitiale(etat: EtatPriseRdv): Saisie {
  return { patientId: etat.patient, patient: null, medecinId: etat.medecin, debut: etat.debut, motif: "", precisions: "", rappelSms: false };
}

function reduire(s: Saisie, a: ActionSaisie): Saisie {
  switch (a.type) {
    case "patient":
      return { ...s, patientId: a.patient.id, patient: a.patient };
    case "medecin":
      return { ...s, medecinId: a.id, debut: a.garderDebut || a.id === s.medecinId ? s.debut : null };
    case "creneau":
      return { ...s, debut: a.debut };
    case "motif":
      return { ...s, motif: a.motif };
    case "precisions":
      return { ...s, precisions: a.precisions };
    case "rappelSms":
      return { ...s, rappelSms: a.rappelSms };
  }
}

/** « mar. 8 déc. · 10h00 » (valeur du `Stepper`). */
const resumeCreneau = (debut: string) => `${formatJourCourt(debut)} · ${formatHeure(debut)}`;

function AssistantCreation({ etat }: { etat: EtatPriseRdv }) {
  const router = useRouter();
  const maintenant = useMaintenant();
  const aujourdhui = useAujourdhui();
  const enLigne = useEnLigne();
  const { show } = useToast();
  const creer = useCreerRendezVous();
  const [saisie, dispatch] = useReducer(reduire, etat, saisieInitiale);
  const [echec, setEchec] = useState<Echec | null>(null);
  const lienAbandon = retourOuAccueil(etat.retour);

  const medecins = useQuery(requetes.medecins());
  const fiche = useQuery({ ...requetes.patient(saisie.patientId ?? ""), enabled: !!saisie.patientId && !saisie.patient });
  const patient = saisie.patient ?? (fiche.data ? resumePatient(fiche.data) : null);
  const medecin = medecins.data?.find((m) => m.id === saisie.medecinId) ?? null;
  const fin = medecin && saisie.debut ? finCreneau(medecin, saisie.debut) : null;

  const completude: Completude = {
    patient: !!saisie.patientId && !(fiche.isError && !saisie.patient),
    medecin: !!saisie.medecinId && (medecins.isPending || (!!medecin && medecin.actif)),
    creneau: !!saisie.debut && (!medecin || refusCreneau(medecin, saisie.debut, maintenant) === null),
    motif: !erreurMotif(saisie.motif) && !erreurPrecisions(saisie.precisions),
  };
  // Sans étape dans l'URL, l'étape de départ est figée au premier rendu : choisir un patient ne doit pas faire passer
  // seul à l'étape suivante (seul « Continuer » avance).
  const [etapeDepart] = useState(() => etapeEffective(etat.etape, completude));
  const etape = etapeEffective(etat.etape ?? etapeDepart, completude);
  const index = ETAPES_RDV.indexOf(etape);

  const aller = (cible: EtapeRdv, modif: Partial<Pick<Saisie, "debut">> = {}, remplacer = false) => {
    const lien = lienPriseRdv({ patient: saisie.patientId, medecin: saisie.medecinId, debut: saisie.debut, ...modif, etape: cible, retour: etat.retour });
    if (remplacer) router.replace(lien, { scroll: false });
    else router.push(lien);
  };
  const precedente = etapePrecedente(etape);
  const suivante = etapeSuivante(etape, completude);

  const choisirCreneau = (debut: string) => {
    dispatch({ type: "creneau", debut });
    setEchec(null);
  };

  async function confirmer() {
    if (!saisie.patientId || !saisie.medecinId || !saisie.debut) return;
    setEchec(null);
    try {
      const rdv = await creer.mutateAsync({
        patientId: saisie.patientId,
        medecinId: saisie.medecinId,
        debut: saisie.debut,
        motif: saisie.motif,
        precisions: saisie.precisions.trim() || null,
        rappelSms: saisie.rappelSms,
      });
      const destination = retourApresEnregistrement(etat.retour, rdv);
      const versAgenda = destination.startsWith(ROUTE_AGENDA);
      show({
        kind: "succes",
        message: `Rendez-vous confirmé : ${nomPatient(rdv.patient)}, ${formatJourCourt(rdv.debut)} à ${formatHeure(rdv.debut)}.`,
        action: versAgenda
          ? undefined
          : { label: "Voir dans l’agenda", onAction: () => router.push(lienAgenda({ date: jourIso(new Date(rdv.debut)), vue: "jour", medecin: null, rdv: rdv.id })) },
      });
      router.push(destination);
    } catch (erreur) {
      const e = echecDe(erreur, saisie.debut);
      setEchec(e);
      if (e?.type === "creneau") aller("creneau");
    }
  }

  const etapes = ETAPES_RDV.map((e) => ({
    label: ETAPE_LIBELLES[e],
    value:
      e === "patient" && patient
        ? nomPatient(patient)
        : e === "medecin" && medecin
          ? nomMedecin(medecin)
          : e === "creneau" && saisie.debut
            ? resumeCreneau(saisie.debut)
            : e === "motif" && completude.motif
              ? saisie.motif.trim()
              : undefined,
  }));

  const QUESTIONS: Record<EtapeRdv, Question> = {
    patient: { titre: "Pour quel patient ?", sousTitre: "Recherchez par nom ou téléphone." },
    medecin: { titre: "Avec quel médecin ?", sousTitre: patient ? `Pour ${nomPatient(patient)}` : undefined },
    creneau: {
      titre: "Quel jour, quelle heure ?",
      sousTitre: medecin ? `${nomMedecin(medecin)} · consultations de ${medecin.dureeCreneau} min` : undefined,
    },
    motif: { titre: "Quel est le motif ?", sousTitre: "Visible par le médecin dans son agenda." },
    confirmation: { titre: "Vérifiez et confirmez", sousTitre: "Rien n’est enregistré avant la confirmation." },
  };

  let contenu: ReactNode;
  switch (etape) {
    case "patient":
      contenu = (
        <>
          {saisie.patientId && fiche.isError && !saisie.patient && (
            <Notice ton="erreur" titre="Patient introuvable">
              Ce dossier n’existe pas ou n’est plus accessible. Recherchez le patient.
            </Notice>
          )}
          <EtapePatient
            patient={patient}
            onChoisir={(p) => dispatch({ type: "patient", patient: p })}
            lienCreation={`/patients/nouveau?${new URLSearchParams({ retour: lienPriseRdv({ medecin: saisie.medecinId, debut: saisie.debut, retour: etat.retour }) })}`}
            maintenant={maintenant}
          />
        </>
      );
      break;
    case "medecin":
      contenu = (
        <EtapeMedecin
          medecinId={saisie.medecinId}
          debutSouhaite={saisie.debut}
          onChoisir={(id, garderDebut) => dispatch({ type: "medecin", id, garderDebut })}
          maintenant={maintenant}
          aujourdhui={aujourdhui}
        />
      );
      break;
    case "creneau":
      contenu = medecin ? (
        <>
          {echec?.type === "creneau" && (
            <Notice ton="erreur" titre="Ce créneau ne peut pas être réservé">
              {echec.message}
            </Notice>
          )}
          <EtapeCreneau medecin={medecin} debut={saisie.debut} onChoisir={choisirCreneau} maintenant={maintenant} aujourdhui={aujourdhui} />
        </>
      ) : medecins.isError ? (
        <ErreurChargement titre="Impossible de charger les médecins" prefixe="MED" erreur={medecins.error} enCours={medecins.isFetching} onReessayer={() => void medecins.refetch()} />
      ) : (
        <SkeletonList rows={3} label="Chargement des créneaux…" />
      );
      break;
    case "motif":
      contenu = (
        <EtapeMotif
          motif={saisie.motif}
          precisions={saisie.precisions}
          rappelSms={saisie.rappelSms}
          telephone={patient?.telephone ?? null}
          onMotif={(motif) => dispatch({ type: "motif", motif })}
          onPrecisions={(precisions) => dispatch({ type: "precisions", precisions })}
          onRappelSms={(rappelSms) => dispatch({ type: "rappelSms", rappelSms })}
        />
      );
      break;
    case "confirmation":
      contenu =
        patient && medecin && saisie.debut ? (
          <>
            <div aria-live="polite" className="flex flex-col gap-3 empty:hidden">
              {echec && echec.type !== "creneau" && (
                <BlocEchec
                  echec={echec}
                  medecin={medecin}
                  onChoisir={(debut) => {
                    choisirCreneau(debut);
                    aller("confirmation", { debut }, true);
                  }}
                  onAutreCreneau={() => aller("creneau")}
                />
              )}
            </div>
            <RecapitulatifConfirmation
              patient={patient}
              medecin={medecin}
              debut={saisie.debut}
              fin={fin}
              motif={saisie.motif.trim()}
              precisions={saisie.precisions.trim() || null}
              rappelSms={saisie.rappelSms}
              onModifier={(bloc) => aller(bloc)}
            />
          </>
        ) : (
          <SkeletonList rows={4} label="Chargement du récapitulatif…" />
        );
      break;
  }

  const action: Action =
    etape === "confirmation"
      ? {
          libelle: "Confirmer le rendez-vous",
          onClick: () => void confirmer(),
          desactive: !enLigne || !patient || !medecin || echec?.type === "pris",
          enCours: creer.isPending,
          libelleEnCours: "Enregistrement…",
        }
      : { libelle: `Continuer · ${ETAPE_SUITE[suivante]}`, onClick: () => aller(suivante), desactive: !completude[etape] };

  return (
    <CadreAssistant
      titre="Nouveau rendez-vous"
      etapes={etapes}
      courante={index}
      question={QUESTIONS[etape]}
      lienAbandon={lienAbandon}
      onRetour={precedente ? () => aller(precedente) : undefined}
      action={action}
      horsLigne={!enLigne}
      recap={
        etape === "confirmation" ? null : (
          <RecapitulatifLateral patient={patient} medecin={medecin} debut={saisie.debut} fin={fin} motif={completude.motif ? saisie.motif.trim() : null} />
        )
      }
    >
      {contenu}
    </CadreAssistant>
  );
}

/* ------------------------------------------------------------------ */
/* Reprogrammation                                                     */
/* ------------------------------------------------------------------ */

function AssistantReprogrammation({ etat, rdvId }: { etat: EtatPriseRdv; rdvId: string }) {
  const router = useRouter();
  const maintenant = useMaintenant();
  const aujourdhui = useAujourdhui();
  const enLigne = useEnLigne();
  const { show } = useToast();
  const reprogrammer = useReprogrammerRdv();
  const [debut, setDebut] = useState(etat.debut);
  const [echec, setEchec] = useState<Echec | null>(null);
  const lienAbandon = retourOuAccueil(etat.retour);

  const fiche = useQuery(requetes.rendezVousParId(rdvId));
  const medecins = useQuery(requetes.medecins());
  const rdv = fiche.data;
  const medecin = rdv ? (medecins.data?.find((m) => m.id === rdv.medecin.id) ?? null) : null;
  const fin = medecin && debut ? finCreneau(medecin, debut) : null;

  const completude: Completude = {
    patient: true,
    medecin: true,
    motif: true,
    creneau: !!debut && debut !== rdv?.debut && (!medecin || refusCreneau(medecin, debut, maintenant) === null),
  };
  const [etapeDepart] = useState(() => etapeEffective(etat.etape, completude, ETAPES_REPROGRAMMATION));
  const etape = etapeEffective(etat.etape ?? etapeDepart, completude, ETAPES_REPROGRAMMATION);
  const index = ETAPES_REPROGRAMMATION.indexOf(etape as (typeof ETAPES_REPROGRAMMATION)[number]);
  const aller = (cible: EtapeRdv, nouveauDebut = debut, remplacer = false) => {
    const lien = lienPriseRdv({ rdv: rdvId, debut: nouveauDebut, etape: cible, retour: etat.retour });
    if (remplacer) router.replace(lien, { scroll: false });
    else router.push(lien);
  };
  const choisirCreneau = (d: string) => {
    setDebut(d);
    setEchec(null);
  };

  async function confirmer(cible: RendezVous) {
    if (!debut || !fin) return;
    setEchec(null);
    try {
      const maj = await reprogrammer.mutateAsync({ id: cible.id, version: cible.version, debut, fin });
      show({ kind: "succes", message: `Rendez-vous déplacé : ${nomPatient(maj.patient)}, ${formatJourCourt(maj.debut)} à ${formatHeure(maj.debut)}.` });
      router.push(retourApresEnregistrement(etat.retour, maj));
    } catch (erreur) {
      const e = echecDe(erreur, debut);
      setEchec(e);
      // Version périmée ou état changé : le RDV est relu (créneau actuel, statut), le créneau choisi est gardé.
      if (e?.type === "version") void fiche.refetch();
      if (e?.type === "creneau") aller("creneau");
    }
  }

  const titre = "Reprogrammer le rendez-vous";
  const etapesStepper = ETAPES_REPROGRAMMATION.map((e) => ({ label: ETAPE_LIBELLES[e], value: e === "creneau" && debut && completude.creneau ? resumeCreneau(debut) : undefined }));
  const sansCadre = (contenu: ReactNode) => (
    <main className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 px-4 pt-4 lg:px-10 lg:pt-8">
      <h1 className="font-titre text-titre-ecran font-extrabold lg:text-titre-page">{titre}</h1>
      <div className={PANNEAU}>{contenu}</div>
    </main>
  );

  if (fiche.isError && !rdv) {
    return sansCadre(<ErreurChargement titre="Impossible de charger le rendez-vous" prefixe="RDV" erreur={fiche.error} enCours={fiche.isFetching} onReessayer={() => void fiche.refetch()} />);
  }
  if (!rdv || medecins.isPending) return sansCadre(<SkeletonList rows={4} label="Chargement du rendez-vous…" />);

  const refus = refusReprogrammation(rdv, maintenant);
  if (refus || !medecin) {
    return sansCadre(
      <ErrorState
        title="Ce rendez-vous ne peut plus être déplacé"
        description={refus ? MESSAGES_REFUS[refus] : "La fiche du médecin est introuvable."}
        icon="calendar"
        action={
          <Link href={lienAbandon} className={buttonClasses({ variant: "secondaire" })}>
            Retour
          </Link>
        }
      />,
    );
  }

  const avant = { debut: rdv.debut, fin: rdv.fin };
  const QUESTIONS: Partial<Record<EtapeRdv, Question>> = {
    creneau: {
      titre: "Quel nouveau créneau ?",
      sousTitre: (
        <>
          <span className="break-words">{nomPatient(rdv.patient)}</span> · {nomMedecin(medecin)}, actuellement le {formatJourDate(rdv.debut)} à {formatHeure(rdv.debut)}
        </>
      ),
    },
    confirmation: { titre: "Vérifiez et confirmez", sousTitre: "Rien n’est modifié avant la confirmation." },
  };

  const contenu =
    etape === "creneau" ? (
      <>
        {echec?.type === "creneau" && (
          <Notice ton="erreur" titre="Ce créneau ne peut pas être réservé">
            {echec.message}
          </Notice>
        )}
        <EtapeCreneau medecin={medecin} debut={debut} onChoisir={choisirCreneau} maintenant={maintenant} aujourdhui={aujourdhui} />
      </>
    ) : (
      debut && (
        <>
          <div aria-live="polite" className="flex flex-col gap-3 empty:hidden">
            {echec?.type === "version" && (
              <Notice ton="info" titre="Rendez-vous modifié sur un autre poste" icon="alert">
                {echec.message} Le rendez-vous a été relu ; vérifiez puis confirmez à nouveau.
              </Notice>
            )}
            {echec && echec.type !== "creneau" && echec.type !== "version" && (
              <BlocEchec
                echec={echec}
                medecin={medecin}
                onChoisir={(d) => {
                  choisirCreneau(d);
                  aller("confirmation", d, true);
                }}
                onAutreCreneau={() => aller("creneau")}
              />
            )}
          </div>
          <RecapitulatifConfirmation
            patient={rdv.patient}
            medecin={rdv.medecin}
            debut={debut}
            fin={fin}
            motif={rdv.motif}
            precisions={rdv.precisions ?? null}
            rappelSms={rdv.rappelSms}
            avant={avant}
            onModifier={() => aller("creneau")}
          />
        </>
      )
    );

  const action: Action =
    etape === "confirmation"
      ? {
          libelle: "Confirmer le déplacement",
          onClick: () => void confirmer(rdv),
          desactive: !enLigne || echec?.type === "pris",
          enCours: reprogrammer.isPending,
          libelleEnCours: "Enregistrement…",
        }
      : { libelle: `Continuer · ${ETAPE_SUITE.confirmation}`, onClick: () => aller("confirmation"), desactive: !completude.creneau };

  return (
    <CadreAssistant
      titre={titre}
      etapes={etapesStepper}
      courante={index}
      question={QUESTIONS[etape] ?? { titre }}
      lienAbandon={lienAbandon}
      onRetour={etape === "confirmation" ? () => aller("creneau") : undefined}
      action={action}
      horsLigne={!enLigne}
      recap={etape === "confirmation" ? null : <RecapitulatifLateral patient={rdv.patient} medecin={rdv.medecin} debut={debut} fin={fin} motif={rdv.motif} avant={avant} />}
    >
      {contenu}
    </CadreAssistant>
  );
}

export function EcranPriseRdv({ etat }: { etat: EtatPriseRdv }) {
  return etat.rdv ? <AssistantReprogrammation etat={etat} rdvId={etat.rdv} /> : <AssistantCreation etat={etat} />;
}

"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useDeferredValue, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons/Icon";
import { DayStrip } from "@/components/rdv/DayStrip";
import { SlotPicker } from "@/components/rdv/SlotPicker";
import { Avatar } from "@/components/ui/Avatar";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input, SearchInput, Textarea } from "@/components/ui/Input";
import { RadioCards } from "@/components/ui/RadioCards";
import { Chip } from "@/components/ui/Segmented";
import { EmptyState, SkeletonList } from "@/components/ui/States";
import { Switch } from "@/components/ui/Switch";
import { formatAge, formatJourDate, formatJourHeureProche, formatPlageJours, nomMedecin, nomPatient, sexeCourt } from "@/lib/format";
import { ajouterJours, jourDeSemaine, jourIso, plageSemaine } from "@/lib/horloge";
import { formatInternational } from "@/lib/phone";
import { libelleInactivite } from "@/lib/medecins";
import { MOTIFS_SUGGERES, erreurMotif, erreurPrecisions } from "@/lib/prise-rdv";
import { requetes } from "@/lib/query/requetes";
import {
  creneauxDuJour,
  dernierJourReservable,
  finCreneau,
  premierCreneauLibre,
  prochainsCreneauxLibres,
  rdvSurCreneau,
  refusCreneau,
} from "@/lib/regles-creneau";
import { MOTIF_RDV_MAX, PRECISIONS_RDV_MAX, type Medecin, type PatientResume } from "@/lib/types";
import { ErreurChargement } from "../../_accueil/communs";

/*
 * Étapes de l'assistant de prise de RDV (R-Mobile 01 à 04, R-Bureau) : patient, médecin, date et créneau, motif.
 * Chaque étape reçoit la saisie et signale les choix ; l'état vit dans `EcranPriseRdv` (useReducer).
 */

/** Résumé d'un patient (liste, fiche) : ce que garde l'assistant. */
export function resumePatient(p: PatientResume): PatientResume {
  return { id: p.id, nom: p.nom, prenoms: p.prenoms, telephone: p.telephone, sexe: p.sexe, dateNaissance: p.dateNaissance };
}

/** « F · 37 ans · +225 07 49 12 70 44 » : le numéro n'est jamais coupé. */
function DetailPatient({ patient, maintenant }: { patient: PatientResume; maintenant: Date }) {
  return (
    <>
      {sexeCourt(patient.sexe)} · {formatAge(patient.dateNaissance, maintenant)} ·{" "}
      <span className="whitespace-nowrap">{formatInternational(patient.telephone)}</span>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 1. Patient                                                          */
/* ------------------------------------------------------------------ */

/** Nombre de caractères à partir duquel la recherche part (deux lettres ou deux chiffres). */
const RECHERCHE_MIN = 2;

export function EtapePatient({
  patient,
  onChoisir,
  lienCreation,
  maintenant,
}: {
  patient: PatientResume | null;
  onChoisir: (patient: PatientResume) => void;
  lienCreation: string;
  maintenant: Date;
}) {
  const [saisie, setSaisie] = useState("");
  const recherche = useDeferredValue(saisie.trim());
  const active = recherche.length >= RECHERCHE_MIN;
  const resultats = useQuery({ ...requetes.patients({ q: recherche, page: 1, taille: 8 }), enabled: active });

  const trouves = active ? (resultats.data?.items ?? []) : [];
  const liste: PatientResume[] = trouves.map(resumePatient);
  // Le patient choisi (ou venu de l'URL) reste visible même s'il ne correspond pas à la recherche.
  if (patient && !liste.some((p) => p.id === patient.id)) liste.unshift(patient);

  let contenu: ReactNode = null;
  if (active && resultats.isError && !resultats.data) {
    contenu = (
      <ErreurChargement titre="Impossible de rechercher les patients" prefixe="PAT" erreur={resultats.error} enCours={resultats.isFetching} onReessayer={() => void resultats.refetch()} />
    );
  } else if (active && !resultats.data) {
    contenu = <SkeletonList rows={3} label="Recherche des patients…" />;
  } else if (active && trouves.length === 0) {
    contenu = <EmptyState title="Aucun patient trouvé" description="Vérifiez l’orthographe ou le numéro, ou créez le dossier du patient." />;
  }

  return (
    <div className="flex flex-col gap-4">
      <SearchInput
        label="Rechercher un patient"
        placeholder="Nom, prénoms ou téléphone"
        value={saisie}
        onChange={(e) => setSaisie(e.target.value)}
        onClear={() => setSaisie("")}
        autoComplete="off"
      />
      {!active && !patient && <p className="text-detail text-texte-2">Tapez au moins deux lettres du nom ou deux chiffres du téléphone.</p>}
      {contenu}
      {liste.length > 0 && (
        <RadioCards
          legend={active ? "Patients trouvés" : "Patient choisi"}
          hideLegend
          value={patient?.id ?? null}
          onValueChange={(id) => {
            const choisi = liste.find((p) => p.id === id);
            if (choisi) onChoisir(choisi);
          }}
          options={liste.map((p) => ({
            value: p.id,
            label: <span className="break-words leading-tight">{nomPatient(p)}</span>,
            description: <DetailPatient patient={p} maintenant={maintenant} />,
            leading: <Avatar nom={nomPatient(p)} />,
          }))}
        />
      )}
      <Link href={lienCreation} className={buttonClasses({ variant: "secondaire", fullWidth: true })}>
        <Icon name="plus" strokeWidth={2.4} />
        Créer un nouveau patient
      </Link>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Médecin                                                          */
/* ------------------------------------------------------------------ */

/** Période où l'on cherche le premier créneau libre de chaque médecin : 31 jours (limite de GET /api/rendez-vous). */
const JOURS_RECHERCHE = 30;

export function EtapeMedecin({
  medecinId,
  debutSouhaite,
  onChoisir,
  maintenant,
  aujourdhui,
}: {
  medecinId: string | null;
  /** Créneau venu de l'agenda (`?debut=` sans médecin) ou déjà choisi : on indique qui est libre à cette heure. */
  debutSouhaite: string | null;
  onChoisir: (medecinId: string, garderDebut: boolean) => void;
  maintenant: Date;
  aujourdhui: string;
}) {
  const [specialite, setSpecialite] = useState<string | null>(null);
  const medecins = useQuery(requetes.medecins());
  const au = ajouterJours(aujourdhui, JOURS_RECHERCHE);
  const rdvs = useQuery(requetes.rendezVous({ du: aujourdhui, au }));

  if (medecins.isError && !medecins.data) {
    return <ErreurChargement titre="Impossible de charger les médecins" prefixe="MED" erreur={medecins.error} enCours={medecins.isFetching} onReessayer={() => void medecins.refetch()} />;
  }
  if (!medecins.data) return <SkeletonList rows={4} label="Chargement des médecins…" />;

  const tous = medecins.data;
  const specialites = [...new Set(tous.map((m) => m.specialite))].sort((a, b) => a.localeCompare(b, "fr"));
  const affiches = tous.filter((m) => !specialite || m.specialite === specialite || m.id === medecinId);

  /** Le médecin est-il libre au créneau souhaité ? (inconnu au-delà des 31 jours chargés : le serveur revérifie) */
  const libreA = (m: Medecin, debut: string) =>
    refusCreneau(m, debut, maintenant) === null && !(rdvs.data && rdvSurCreneau(m.id, debut, finCreneau(m, debut), rdvs.data));

  const disponibilite = (m: Medecin): string => {
    if (debutSouhaite && libreA(m, debutSouhaite)) return `Libre ${formatJourHeureProche(debutSouhaite, aujourdhui)}`;
    if (rdvs.isError && !rdvs.data) return "Créneaux libres à l’étape suivante";
    if (!rdvs.data) return "Recherche du premier créneau libre…";
    const premier = premierCreneauLibre(m, rdvs.data, maintenant, au);
    return premier ? `Premier créneau libre : ${formatJourHeureProche(premier.debut, aujourdhui)}` : `Aucun créneau libre d’ici le ${formatJourDate(au)}`;
  };

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Spécialité" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
        <Chip pressed={specialite === null} onClick={() => setSpecialite(null)}>
          Toutes
        </Chip>
        {specialites.map((s) => (
          <Chip key={s} pressed={specialite === s} onClick={() => setSpecialite(s)}>
            {s}
          </Chip>
        ))}
      </div>
      <RadioCards
        legend="Médecins"
        hideLegend
        value={medecinId}
        onValueChange={(id) => {
          const m = tous.find((x) => x.id === id);
          if (m) onChoisir(id, !!debutSouhaite && libreA(m, debutSouhaite));
        }}
        options={affiches.map((m) => ({
          value: m.id,
          label: <span className="break-words leading-tight">{nomMedecin(m)}</span>,
          description: (
            <>
              <span className="block">{m.specialite}</span>
              <span className="block">{m.actif ? disponibilite(m) : (libelleInactivite(m) ?? "Ne consulte pas en ce moment")}</span>
            </>
          ),
          leading: <Avatar nom={nomMedecin(m)} />,
          disabled: !m.actif,
        }))}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Date et créneau                                                  */
/* ------------------------------------------------------------------ */

/** Premier jour réservable : aujourd'hui, ou lundi si l'on est dimanche. */
function premierJour(aujourdhui: string): string {
  return jourDeSemaine(aujourdhui) === 7 ? ajouterJours(aujourdhui, 1) : aujourdhui;
}

export function EtapeCreneau({
  medecin,
  debut,
  onChoisir,
  maintenant,
  aujourdhui,
}: {
  medecin: Medecin;
  debut: string | null;
  onChoisir: (debut: string) => void;
  maintenant: Date;
  aujourdhui: string;
}) {
  const debutJours = premierJour(aujourdhui);
  const limite = dernierJourReservable(aujourdhui);
  const consulte = (j: string) => creneauxDuJour(medecin, j, []).length > 0;
  const reservable = (j: string) => j >= debutJours && j <= limite && jourDeSemaine(j) !== 7 && consulte(j);

  const [jour, setJour] = useState(() => {
    const souhaite = debut ? jourIso(new Date(debut)) : debutJours;
    return reservable(souhaite) ? souhaite : (premierReservable(debutJours) ?? debutJours);
  });

  /** Premier jour réservable de la semaine qui contient `j`, à partir de `j`. */
  function premierReservable(j: string): string | null {
    const { au } = plageSemaine(j);
    for (let x = j; x <= au; x = ajouterJours(x, 1)) if (reservable(x)) return x;
    return null;
  }

  const semaine = plageSemaine(jour);
  const rdvs = useQuery(requetes.rendezVous({ du: semaine.du, au: semaine.au, medecinId: medecin.id }));
  const jours = Array.from({ length: 6 }, (_, i) => ajouterJours(semaine.du, i));
  const semainePrecedente = ajouterJours(semaine.du, -7);
  const semaineSuivante = ajouterJours(semaine.du, 7);
  const precedentePossible = ajouterJours(semainePrecedente, 5) >= debutJours;
  const suivantePossible = semaineSuivante <= limite;

  const allerSemaine = (du: string) => setJour(premierReservable(du < debutJours ? debutJours : du) ?? (du < debutJours ? debutJours : du));

  const creneaux = rdvs.data ? creneauxDuJour(medecin, jour, rdvs.data) : null;
  const libres = creneaux?.filter((c) => c.disponible && Date.parse(c.debut) > maintenant.getTime()) ?? [];
  const lendemain = `${ajouterJours(jour, 1)}T00:00:00.000Z`;
  const prochainDansSemaine = rdvs.data ? (prochainsCreneauxLibres(medecin, lendemain, rdvs.data, maintenant, { nombre: 1, au: semaine.au })[0] ?? null) : null;

  let contenu: ReactNode;
  if (rdvs.isError && !rdvs.data) {
    contenu = <ErreurChargement titre="Impossible de charger les créneaux" prefixe="CRN" erreur={rdvs.error} enCours={rdvs.isFetching} onReessayer={() => void rdvs.refetch()} />;
  } else if (!creneaux) {
    contenu = <SkeletonList rows={3} label="Chargement des créneaux…" />;
  } else if (!reservable(jour)) {
    contenu = <EmptyState title="Pas de consultation ce jour" description={`${nomMedecin(medecin)} ne consulte pas ce jour-là.`} />;
  } else if (libres.length === 0) {
    contenu = (
      <EmptyState
        title={prochainDansSemaine ? "Aucun créneau libre ce jour" : "Aucun créneau libre cette semaine"}
        description={
          prochainDansSemaine
            ? `Prochain créneau libre : ${formatJourHeureProche(prochainDansSemaine.debut, aujourdhui)}.`
            : `Tous les créneaux de ${nomMedecin(medecin)} sont pris jusqu’au ${formatJourDate(semaine.au)}.`
        }
        action={
          prochainDansSemaine ? (
            <Button variant="secondaire" onClick={() => setJour(jourIso(new Date(prochainDansSemaine.debut)))}>
              Voir {formatJourDate(prochainDansSemaine.debut)}
            </Button>
          ) : suivantePossible ? (
            <Button variant="secondaire" onClick={() => allerSemaine(semaineSuivante)}>
              Semaine suivante
            </Button>
          ) : undefined
        }
      />
    );
  } else {
    contenu = <SlotPicker creneaux={creneaux} value={debut} onValueChange={onChoisir} maintenant={maintenant} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <Button variant="fantome" size="sm" className="w-11 px-0" disabled={!precedentePossible} aria-label="Semaine précédente" onClick={() => allerSemaine(semainePrecedente)}>
          <Icon name="chevronLeft" size={20} strokeWidth={2.2} />
        </Button>
        <p className="text-center font-bold">Semaine {formatPlageJours(semaine.du, semaine.au)}</p>
        <Button variant="fantome" size="sm" className="w-11 px-0" disabled={!suivantePossible} aria-label="Semaine suivante" onClick={() => allerSemaine(semaineSuivante)}>
          <Icon name="chevronRight" size={20} strokeWidth={2.2} />
        </Button>
      </div>
      <DayStrip days={jours.map((j) => ({ date: j, disabled: !reservable(j) }))} value={jour} onValueChange={setJour} className="lg:justify-between" />
      {contenu}
      {jour === aujourdhui && creneaux && <p className="text-detail text-texte-2">Les créneaux passés d’aujourd’hui ne sont plus proposés.</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Motif                                                            */
/* ------------------------------------------------------------------ */

export function EtapeMotif({
  motif,
  precisions,
  rappelSms,
  telephone,
  onMotif,
  onPrecisions,
  onRappelSms,
}: {
  motif: string;
  precisions: string;
  rappelSms: boolean;
  /** Téléphone du patient (E.164), s'il est connu. */
  telephone: string | null;
  onMotif: (motif: string) => void;
  onPrecisions: (precisions: string) => void;
  onRappelSms: (rappel: boolean) => void;
}) {
  const [vu, setVu] = useState(false);
  const erreur = vu ? erreurMotif(motif) : null;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Field label="Motif" hint={`${motif.length} / ${MOTIF_RDV_MAX} · visible par le médecin dans son agenda`} error={erreur}>
          <Input value={motif} onChange={(e) => onMotif(e.target.value)} onBlur={() => setVu(true)} maxLength={MOTIF_RDV_MAX} autoComplete="off" />
        </Field>
        <div role="group" aria-label="Motifs fréquents" className="flex flex-wrap gap-2">
          {MOTIFS_SUGGERES.map((m) => (
            <Chip key={m} pressed={motif.trim() === m} onClick={() => onMotif(m)}>
              {m}
            </Chip>
          ))}
        </div>
      </div>
      <Field label="Précisions" optional hint={`${precisions.length} / ${PRECISIONS_RDV_MAX}`} error={erreurPrecisions(precisions)}>
        <Textarea value={precisions} onChange={(e) => onPrecisions(e.target.value)} maxLength={PRECISIONS_RDV_MAX} rows={3} />
      </Field>
      <Switch
        checked={rappelSms}
        onCheckedChange={onRappelSms}
        label="Rappel par SMS la veille"
        description={
          telephone ? (
            <>
              Au <span className="whitespace-nowrap">{formatInternational(telephone)}</span>. Demande enregistrée avec le rendez-vous.
            </>
          ) : (
            "Demande enregistrée avec le rendez-vous."
          )
        }
      />
    </div>
  );
}

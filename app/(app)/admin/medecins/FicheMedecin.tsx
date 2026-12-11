"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons/Icon";
import { useMaintenant } from "@/components/horloge/HorlogeProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Input, Select } from "@/components/ui/Input";
import { Chip } from "@/components/ui/Segmented";
import { ErrorState, Notice, Skeleton, SkeletonList } from "@/components/ui/States";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { lienAgenda } from "@/lib/agenda";
import { ApiError, messageErreur } from "@/lib/api";
import { cn } from "@/lib/cn";
import { lienComptes } from "@/lib/comptes";
import { formatCompte, formatDateTitre, formatHeure, nomMedecin, nomPatient } from "@/lib/format";
import { jourIso } from "@/lib/horloge";
import {
  CHAMPS_MEDECIN,
  MOTIF_INACTIVITE_MAX,
  NOM_MEDECIN_MAX,
  PRENOMS_MEDECIN_MAX,
  SPECIALITE_MAX,
  SUGGESTIONS_MOTIF_INACTIVITE,
  SUGGESTIONS_SPECIALITE,
  diffMedecin,
  donneesMedecinDe,
  isoDeSaisie,
  libelleInactivite,
  lienMedecins,
  resumeHoraires,
  validerHoraires,
  validerMedecin,
  type ChampMedecin,
  type ErreursHoraires,
  type ErreursMedecin,
} from "@/lib/medecins";
import { dateSaisie, masqueDateSaisie } from "@/lib/patients";
import { formatInternational } from "@/lib/phone";
import { useEnLigne } from "@/lib/query/en-ligne";
import { useCreerMedecin, useModifierMedecin } from "@/lib/query/mutations";
import { requetes } from "@/lib/query/requetes";
import { DUREES_CRENEAU, type ChangementChamp, type Compte, type DonneesMedecin, type Medecin, type PlageHoraire, type RdvAReprogrammer } from "@/lib/types";
import { ErreurChargement } from "../../_accueil/communs";
import { PastilleStatut } from "../_gestion/communs";
import { HorairesMedecin } from "./HorairesMedecin";

/*
 * Fiche d'un médecin, modifiable sur place (G-Mobile 02, G-Bureau-Medecins, BL-GMedecins) ; création (`?nouveau=1`).
 * - "ecran" (mobile) : plein écran, retour vers la liste, horaires en liste de jours ;
 * - "panneau" (ordinateur) : à droite du tableau, horaires en grille Matin / Après-midi.
 * Réponses du serveur :
 * - 409 `rdv-a-reprogrammer` : `Dialog` des RDV qui sortiraient des horaires (ou d'un médecin désactivé) ; rien n'est
 *   annulé, « Confirmer » renvoie la fiche avec `rdvConfirmes` et ces RDV sont signalés « à reprogrammer » ;
 * - 409 `version-perimee` : fiche rechargée, saisie conservée, valeurs changées entre-temps montrées ;
 * - 400 : messages par champ ; autre échec : toast « Réessayer ».
 * Les RDV à reprogrammer de ce médecin (GET /api/medecins/{id}/a-reprogrammer) restent listés, avec un lien vers l'agenda.
 */

type Saisie = {
  nom: string;
  prenoms: string;
  specialite: string;
  dureeCreneau: number;
  horaires: PlageHoraire[];
  actif: boolean;
  motif: string;
  dateRetour: string;
};

const SAISIE_VIDE: Saisie = { nom: "", prenoms: "", specialite: "", dureeCreneau: 30, horaires: [], actif: true, motif: "", dateRetour: "" };

function saisieDe(m: Medecin | null): Saisie {
  if (!m) return SAISIE_VIDE;
  const d = donneesMedecinDe(m);
  return {
    nom: d.nom,
    prenoms: d.prenoms,
    specialite: d.specialite,
    dureeCreneau: d.dureeCreneau,
    horaires: d.horaires,
    actif: d.actif,
    motif: d.motifInactivite ?? "",
    dateRetour: d.dateRetour ? dateSaisie(d.dateRetour) : "",
  };
}

function corpsDe(s: Saisie): Record<string, unknown> {
  return {
    nom: s.nom,
    prenoms: s.prenoms,
    specialite: s.specialite,
    dureeCreneau: s.dureeCreneau,
    horaires: s.horaires,
    actif: s.actif,
    motifInactivite: s.actif ? null : s.motif,
    dateRetour: s.actif ? null : isoDeSaisie(s.dateRetour),
  };
}

/** Contrôle complet (mêmes règles que le serveur) : données prêtes, erreurs par champ et par jour. */
function verifier(s: Saisie, maintenant: Date): { donnees: DonneesMedecin | null; erreurs: ErreursMedecin; jours: ErreursHoraires } {
  const v = validerMedecin(corpsDe(s), maintenant);
  const h = validerHoraires(s.horaires, s.dureeCreneau);
  return { donnees: v.ok ? v.donnees : null, erreurs: v.ok ? {} : v.erreurs, jours: h.ok ? {} : h.jours };
}

const lienRdv = (r: RdvAReprogrammer) => lienAgenda({ date: jourIso(new Date(r.debut)), vue: "jour", medecin: r.medecin.id, rdv: r.id });

/** RDV à reprogrammer : date, heure, patient (jamais tronqué), téléphone (jamais coupé), lien vers l'agenda si demandé. */
function ListeRdv({ rdvs, liens }: { rdvs: RdvAReprogrammer[]; liens: boolean }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {rdvs.map((r) => {
        const contenu = (
          <>
            <span className="block font-bold">
              {formatDateTitre(r.debut)} · {formatHeure(r.debut)}
            </span>
            <span className="block break-words leading-tight">{nomPatient(r.patient)}</span>
            <span className="block text-detail text-texte-2">
              <span className="whitespace-nowrap">{formatInternational(r.patient.telephone)}</span> · {r.motif}
            </span>
          </>
        );
        return (
          <li key={r.id}>
            {liens ? (
              <Link href={lienRdv(r)} className="block min-h-11 rounded-champ bg-surface px-3.5 py-2 text-encre shadow-[inset_0_0_0_1px_var(--filet)] hover:bg-lin/50">
                {contenu}
              </Link>
            ) : (
              <div className="rounded-champ bg-surface px-3.5 py-2 shadow-[inset_0_0_0_1px_var(--filet)]">{contenu}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** RDV de ce médecin signalés « à reprogrammer » (après une modification confirmée), avec un lien vers l'agenda. */
function AReprogrammer({ requete }: { requete: UseQueryResult<RdvAReprogrammer[]> }) {
  if (requete.isError && !requete.data) {
    return (
      <Notice ton="erreur" titre="RDV à reprogrammer indisponibles.">
        {messageErreur(requete.error)}
      </Notice>
    );
  }
  if (!requete.data?.length) return null;
  return <ListeAReprogrammer rdvs={requete.data} />;
}

function ListeAReprogrammer({ rdvs }: { rdvs: RdvAReprogrammer[] }) {
  const id = useId();
  const n = rdvs.length;
  return (
    <section aria-labelledby={id}>
      <Notice ton="info" icon="warning">
        <p id={id} className="font-bold">
          {formatCompte(n, "RDV à reprogrammer", "RDV à reprogrammer")}
        </p>
        <p className="mb-2.5">Hors des horaires de consultation. Prévenez {n > 1 ? "les patients" : "le patient"}, puis déplacez ou annulez depuis l’agenda.</p>
        <ListeRdv rdvs={rdvs} liens />
      </Notice>
    </section>
  );
}

/** 409 `rdv-a-reprogrammer` : confirmation explicite. Rien n'est annulé. */
function DialogAReprogrammer({
  rdvs,
  desactivation,
  enCours,
  onRevenir,
  onConfirmer,
}: {
  rdvs: RdvAReprogrammer[];
  desactivation: boolean;
  enCours: boolean;
  onRevenir: () => void;
  onConfirmer: () => void;
}) {
  const n = rdvs.length;
  return (
    <Dialog
      open
      onClose={onRevenir}
      title={desactivation ? `${formatCompte(n, "RDV planifié", "RDV planifiés")} avec ce médecin` : `${formatCompte(n, "RDV", "RDV")} hors des nouveaux horaires`}
      description={`Aucun ne sera annulé. En confirmant, ${n > 1 ? "ils seront signalés" : "il sera signalé"} « à reprogrammer » et la confirmation est inscrite au journal d’audit.`}
      footer={
        <>
          <Button variant="secondaire" onClick={onRevenir}>
            Revenir
          </Button>
          <Button loading={enCours} loadingLabel="Enregistrement…" onClick={onConfirmer}>
            Confirmer
          </Button>
        </>
      }
    >
      <div className="max-h-[45vh] overflow-y-auto">
        <ListeRdv rdvs={rdvs} liens={false} />
      </div>
    </Dialog>
  );
}

/** Conflit de version : la fiche a changé sur un autre poste pendant la saisie. */
function AvertissementConflit({ changements, enCours, onEnregistrer, onReprendre }: { changements: ChangementChamp[]; enCours: boolean; onEnregistrer: () => void; onReprendre: () => void }) {
  const titre = useRef<HTMLParagraphElement>(null);
  useEffect(() => titre.current?.focus(), []);
  return (
    <Notice ton="erreur">
      <p ref={titre} tabIndex={-1} className="font-bold outline-none">
        Cette fiche vient d’être modifiée sur un autre poste.
      </p>
      {changements.length > 0 && (
        <ul className="my-2 flex flex-col gap-1.5">
          {changements.map((c) => (
            <li key={c.champ}>
              <span className="block text-detail font-bold uppercase tracking-wider text-texte-2">{c.libelle}</span>
              <span className="break-words font-bold">{c.apres ?? <span className="italic">vide</span>}</span>
            </li>
          ))}
        </ul>
      )}
      <p>Votre saisie est conservée. Enregistrez-la, ou reprenez la version à jour.</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button size="sm" loading={enCours} loadingLabel="Enregistrement…" onClick={onEnregistrer}>
          Enregistrer mes valeurs
        </Button>
        <Button variant="secondaire" size="sm" onClick={onReprendre}>
          Reprendre la version à jour
        </Button>
      </div>
    </Notice>
  );
}

/**
 * En-tête clair (G-Mobile 02, G-Bureau-Medecins) : retour (mobile) ou fermeture (panneau), avatar, nom, spécialité,
 * statut, compte lié (« Créer son compte » s'il n'en a pas).
 */
function Entete({
  medecin,
  disposition,
  lienRetour,
  compte,
  comptesCharges,
}: {
  medecin: Medecin | null;
  disposition: "ecran" | "panneau";
  lienRetour: string;
  compte: Compte | null;
  comptesCharges: boolean;
}) {
  const ecran = disposition === "ecran";
  const Titre = ecran ? "h1" : "h2";
  const lienCompte = "inline-flex min-h-11 items-center gap-1.5 font-semibold text-action underline underline-offset-2";
  return (
    <header className={cn("flex flex-col gap-3", ecran ? "px-4 pt-3" : "px-6 pt-5")}>
      <div className="flex items-center justify-between gap-3">
        {ecran ? (
          <Link href={lienRetour} className="-ml-1 inline-flex h-11 items-center gap-1 font-bold">
            <Icon name="chevronLeft" size={18} strokeWidth={2.2} />
            Médecins
          </Link>
        ) : (
          <span className="text-detail font-bold uppercase tracking-wider text-texte-2">{medecin ? "Fiche médecin" : "Nouveau médecin"}</span>
        )}
        {!ecran && (
          <Link
            href={lienRetour}
            scroll={false}
            aria-label={medecin ? "Fermer la fiche" : "Fermer sans créer"}
            className="-mr-2 flex size-11 items-center justify-center rounded-xl text-texte-2 hover:bg-lin hover:text-encre"
          >
            <Icon name="close" size={18} strokeWidth={2.2} />
          </Link>
        )}
      </div>

      {medecin ? (
        <div className="flex items-start gap-3.5">
          <Avatar nom={`${medecin.nom} ${medecin.prenoms}`} size="lg" />
          <div className="min-w-0 flex-1">
            <Titre id={`titre-medecin-${disposition}`} className="text-balance break-words font-titre text-titre-ecran font-extrabold">
              {nomMedecin(medecin)}
            </Titre>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-corps text-texte-2">
              {medecin.specialite}
              <PastilleStatut actif={medecin.actif} />
            </p>
            <p className="text-detail text-texte-2">
              {!comptesCharges ? (
                <span className="inline-flex min-h-11 items-center">Compte lié : …</span>
              ) : compte ? (
                <Link href={lienComptes({ compte: compte.id })} className={lienCompte}>
                  <Icon name="key" size={16} />
                  <span className="break-all">Compte lié : {compte.email}</span>
                  {!compte.actif && " · désactivé"}
                </Link>
              ) : (
                <Link href={lienComptes({ nouveau: true, medecin: medecin.id })} className={lienCompte}>
                  <Icon name="plus" size={16} strokeWidth={2.4} />
                  Aucun compte · créer son compte
                </Link>
              )}
            </p>
          </div>
        </div>
      ) : (
        <Titre id={`titre-medecin-${disposition}`} className="font-titre text-titre-ecran font-extrabold">
          Nouveau médecin
        </Titre>
      )}
    </header>
  );
}

function Formulaire({
  medecin,
  disposition,
  recharger,
  lienRetour,
}: {
  medecin: Medecin | null;
  disposition: "ecran" | "panneau";
  recharger: () => Promise<Medecin | undefined>;
  lienRetour: string;
}) {
  const router = useRouter();
  const maintenant = useMaintenant();
  const enLigne = useEnLigne();
  const { show } = useToast();
  const creer = useCreerMedecin();
  const modifier = useModifierMedecin();

  const [base, setBase] = useState(medecin);
  const [saisie, setSaisie] = useState<Saisie>(() => saisieDe(medecin));
  const [vus, setVus] = useState<ReadonlySet<ChampMedecin>>(new Set());
  const [essaye, setEssaye] = useState(false);
  const [erreursServeur, setErreursServeur] = useState<ErreursMedecin>({});
  const [aConfirmer, setAConfirmer] = useState<RdvAReprogrammer[] | null>(null);
  const [conflit, setConflit] = useState<ChangementChamp[] | null>(null);
  const [tentative, setTentative] = useState(0);
  const formulaire = useRef<HTMLFormElement>(null);

  const ecran = disposition === "ecran";
  const creation = base === null;
  const enCours = creer.isPending || modifier.isPending;
  const { donnees, erreurs, jours } = verifier(saisie, maintenant);
  const affichees: ErreursMedecin = { ...erreursServeur };
  for (const champ of CHAMPS_MEDECIN) {
    if (erreurs[champ] && (essaye || vus.has(champ))) affichees[champ] = erreurs[champ];
  }
  const joursAffiches = essaye || vus.has("horaires") ? jours : {};
  const sansChangement = !!base && !!donnees && diffMedecin(donneesMedecinDe(base), donnees).changements.length === 0;

  useEffect(() => {
    if (tentative === 0) return;
    formulaire.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalide] button')?.focus();
  }, [tentative]);

  const changer = <K extends keyof Saisie>(champ: K, valeur: Saisie[K]) => {
    setSaisie((s) => ({ ...s, [champ]: valeur }));
    const cle: ChampMedecin = champ === "motif" ? "motifInactivite" : (champ as ChampMedecin);
    setErreursServeur((e) => (cle in e ? Object.fromEntries(Object.entries(e).filter(([c]) => c !== cle)) : e));
    if (champ === "horaires") setVus((v) => new Set(v).add("horaires"));
  };
  const quitter = (champ: ChampMedecin) => setVus((v) => new Set(v).add(champ));

  async function enregistrer(confirmes: string[] = []) {
    setEssaye(true);
    if (!donnees) {
      setTentative((n) => n + 1);
      return;
    }
    const demande = { ...donnees, ...(confirmes.length ? { rdvConfirmes: confirmes } : {}) };
    try {
      const resultat = base ? await modifier.mutateAsync({ id: base.id, version: base.version, demande }) : await creer.mutateAsync(demande);
      setAConfirmer(null);
      show({ kind: "succes", message: base ? `Fiche de ${nomMedecin(resultat)} enregistrée.` : `Fiche de ${nomMedecin(resultat)} créée.` });
      if (base) {
        setBase(resultat);
        setSaisie(saisieDe(resultat));
        setEssaye(false);
        setVus(new Set());
      } else {
        router.push(lienMedecins({ medecin: resultat.id }), { scroll: false });
      }
    } catch (erreur) {
      if (erreur instanceof ApiError) {
        if (erreur.rdvAReprogrammer) {
          setAConfirmer(erreur.problem.rendezVous ?? []);
          return;
        }
        setAConfirmer(null);
        if (erreur.versionPerimee && base) {
          const aJour = await recharger().catch(() => undefined);
          if (aJour) {
            setConflit(diffMedecin(donneesMedecinDe(base), donneesMedecinDe(aJour)).changements);
            setBase(aJour);
            return;
          }
        }
        if (erreur.status === 400 && erreur.problem.errors) {
          const parChamp: ErreursMedecin = {};
          for (const champ of CHAMPS_MEDECIN) {
            const message = erreur.problem.errors[champ]?.[0];
            if (message) parChamp[champ] = message;
          }
          setErreursServeur(parChamp);
          setTentative((n) => n + 1);
          return;
        }
        if (erreur.sessionExpiree) return;
      }
      show({
        kind: "erreur",
        message: (
          <>
            <strong>Échec de l’enregistrement.</strong> {messageErreur(erreur)}
          </>
        ),
        action: { label: "Réessayer", onAction: () => void enregistrer(confirmes) },
      });
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!enCours) void enregistrer();
  };

  const aReprogrammer = useQuery({ ...requetes.rdvAReprogrammer(base?.id ?? ""), enabled: !!base });

  return (
    <form ref={formulaire} noValidate onSubmit={onSubmit} aria-labelledby={`titre-medecin-${disposition}`} className={cn("flex flex-col gap-5", ecran ? "px-4 pb-8 pt-4" : "px-6 pb-6 pt-4")}>
      <div aria-live="polite" className="flex flex-col gap-3 empty:hidden">
        {!enLigne && (
          <Notice ton="hors-ligne" titre="Hors connexion.">
            Votre saisie est conservée ; vous pourrez enregistrer au retour du réseau.
          </Notice>
        )}
        {conflit && (
          <AvertissementConflit
            changements={conflit}
            enCours={enCours}
            onEnregistrer={() => {
              setConflit(null);
              void enregistrer();
            }}
            onReprendre={() => {
              setSaisie(saisieDe(base));
              setErreursServeur({});
              setConflit(null);
            }}
          />
        )}
      </div>

      {base && <AReprogrammer requete={aReprogrammer} />}

      <div className="flex flex-col gap-3 rounded-carte bg-fond p-4 shadow-[inset_0_0_0_1px_var(--filet)]">
        <Switch
          checked={saisie.actif}
          onCheckedChange={(actif) => changer("actif", actif)}
          label="Médecin actif"
          description={saisie.actif ? "Proposé à la prise de rendez-vous." : "Absent de la prise de rendez-vous ; ses horaires sont gardés."}
        />
        {!saisie.actif && (
          <>
            <Field label="Motif" error={affichees.motifInactivite} hint="Affiché aux secrétaires, par exemple « En congé ».">
              <Input value={saisie.motif} onChange={(e) => changer("motif", e.target.value)} onBlur={() => quitter("motifInactivite")} maxLength={MOTIF_INACTIVITE_MAX} />
            </Field>
            <div className="-mt-1 flex flex-wrap gap-2" role="group" aria-label="Motifs fréquents">
              {SUGGESTIONS_MOTIF_INACTIVITE.map((m) => (
                <Chip key={m} pressed={saisie.motif === m} onClick={() => changer("motif", m)}>
                  {m}
                </Chip>
              ))}
            </div>
            <Field
              label="Date de retour"
              optional
              hint={`Format jj/mm/aaaa${saisie.motif.trim() ? ` · « ${libelleInactivite({ actif: false, motifInactivite: saisie.motif.trim(), dateRetour: isoDeSaisie(saisie.dateRetour) })} »` : ""}`}
              error={affichees.dateRetour}
            >
              <Input
                value={saisie.dateRetour}
                onChange={(e) => changer("dateRetour", masqueDateSaisie(e.target.value))}
                onBlur={() => quitter("dateRetour")}
                inputMode="numeric"
                placeholder="jj/mm/aaaa"
              />
            </Field>
          </>
        )}
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <Field label="Nom" error={affichees.nom} hint="Sans « Dr ».">
          <Input value={saisie.nom} onChange={(e) => changer("nom", e.target.value)} onBlur={() => quitter("nom")} autoCapitalize="words" maxLength={NOM_MEDECIN_MAX} />
        </Field>
        <Field label="Prénoms" error={affichees.prenoms}>
          <Input value={saisie.prenoms} onChange={(e) => changer("prenoms", e.target.value)} onBlur={() => quitter("prenoms")} autoCapitalize="words" maxLength={PRENOMS_MEDECIN_MAX} />
        </Field>
        <div className="col-span-2 flex flex-col gap-2">
          <Field label="Spécialité" error={affichees.specialite}>
            <Input value={saisie.specialite} onChange={(e) => changer("specialite", e.target.value)} onBlur={() => quitter("specialite")} maxLength={SPECIALITE_MAX} />
          </Field>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Spécialités fréquentes">
            {SUGGESTIONS_SPECIALITE.map((s) => (
              <Chip key={s} pressed={saisie.specialite === s} onClick={() => changer("specialite", s)}>
                {s}
              </Chip>
            ))}
          </div>
        </div>
        <Field label="Durée d’un créneau" error={affichees.dureeCreneau} hint="Les RDV déjà pris gardent leur durée." className="col-span-2">
          <Select value={String(saisie.dureeCreneau)} onChange={(e) => changer("dureeCreneau", Number(e.target.value))}>
            {DUREES_CRENEAU.map((d) => (
              <option key={d} value={d}>
                Créneaux de {d} min
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <fieldset className="flex flex-col gap-2" data-invalide={affichees.horaires ? "" : undefined}>
        <legend className="mb-2 font-titre text-titre-carte font-bold">Horaires de consultation</legend>
        <HorairesMedecin
          horaires={saisie.horaires}
          dureeCreneau={saisie.dureeCreneau}
          onChange={(h) => changer("horaires", h)}
          disposition={ecran ? "liste" : "grille"}
          erreur={affichees.horaires}
          erreursJours={joursAffiches}
        />
      </fieldset>

      <div className={cn("flex flex-col gap-3 border-t border-filet pt-5", !ecran && "sm:flex-row sm:items-center sm:justify-end")}>
        {sansChangement && <p className="text-detail text-texte-2 sm:mr-auto">Aucune modification pour l’instant.</p>}
        {creation && !ecran && (
          <Link href={lienRetour} scroll={false} className={buttonClasses({ variant: "secondaire" })}>
            Annuler
          </Link>
        )}
        <Button type="submit" size="lg" fullWidth={ecran} loading={enCours && !aConfirmer} loadingLabel="Enregistrement…" disabled={!enLigne || sansChangement}>
          {creation ? "Créer la fiche" : "Enregistrer la fiche"}
        </Button>
      </div>
      {!creation && <p className="-mt-2 text-detail text-texte-2">Chaque modification est inscrite au journal d’audit. Aucun RDV n’est annulé automatiquement.</p>}

      {aConfirmer && (
        <DialogAReprogrammer
          rdvs={aConfirmer}
          desactivation={!!base?.actif && !saisie.actif}
          enCours={enCours}
          onRevenir={() => setAConfirmer(null)}
          onConfirmer={() => void enregistrer(aConfirmer.map((r) => r.id))}
        />
      )}
    </form>
  );
}

export function FicheMedecin({
  fiche,
  creation,
  disposition,
  lienRetour,
  comptes,
}: {
  fiche: UseQueryResult<Medecin>;
  creation: boolean;
  disposition: "ecran" | "panneau";
  lienRetour: string;
  comptes: UseQueryResult<Compte[]>;
}) {
  const ecran = disposition === "ecran";
  const cadre = ecran ? "" : "overflow-hidden rounded-panneau bg-surface shadow-[inset_0_0_0_1px_var(--filet)]";
  const retour = (
    <Link href={lienRetour} scroll={false} className={buttonClasses({ variant: "secondaire" })}>
      Retour aux médecins
    </Link>
  );

  if (!creation && fiche.isError && !fiche.data) {
    const status = fiche.error instanceof ApiError ? fiche.error.status : 0;
    return (
      <div className={cn(cadre, ecran ? "px-4 pt-6" : "p-[22px]")}>
        {status === 404 ? (
          <ErrorState title="Médecin introuvable" description="Cette fiche n’existe pas ou n’est plus disponible." code="ERR-MED-404" icon="stethoscope" action={retour} />
        ) : (
          <ErreurChargement titre="Impossible de charger la fiche" prefixe="MED" erreur={fiche.error} enCours={fiche.isFetching} onReessayer={() => void fiche.refetch()} />
        )}
      </div>
    );
  }
  if (!creation && !fiche.data) {
    return (
      <div className={cn(cadre, ecran ? "px-5 pt-6" : "p-[22px]")}>
        <span className="sr-only">Chargement de la fiche…</span>
        <Skeleton className="mb-4 h-24 rounded-carte" />
        <SkeletonList rows={4} label="Chargement de la fiche…" />
      </div>
    );
  }

  const medecin = creation ? null : (fiche.data ?? null);
  const compte = medecin ? (comptes.data?.find((c) => c.medecinId === medecin.id) ?? null) : null;
  return (
    <article aria-labelledby={`titre-medecin-${disposition}`} className={cn(cadre, "flex flex-col")}>
      <Entete medecin={medecin} disposition={disposition} lienRetour={lienRetour} compte={compte} comptesCharges={!!comptes.data} />
      <Formulaire
        key={medecin?.id ?? "nouveau"}
        medecin={medecin}
        disposition={disposition}
        recharger={async () => (await fiche.refetch()).data}
        lienRetour={lienRetour}
      />
    </article>
  );
}

/** Résumé des horaires (liste) : « Lun – ven · 08h–12h, 14h–17h », « En congé jusqu’au … », ou « Aucun horaire ». */
export function resumeMedecin(m: Medecin): string {
  return libelleInactivite(m) ?? (m.horaires.length ? resumeHoraires(m.horaires) : "Aucun horaire");
}

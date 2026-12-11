"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "@/components/icons/Icon";
import { useMaintenant } from "@/components/horloge/HorlogeProvider";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { RadioCards } from "@/components/ui/RadioCards";
import { ErrorState, Notice, SkeletonList } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatAge, formatDateSimple, nomPatient } from "@/lib/format";
import {
  ADRESSE_MAX,
  NOM_MAX,
  PRENOMS_MAX,
  ROUTE_PATIENTS,
  champsModifies,
  dateSaisie,
  diffPatient,
  fusionnerSurConflit,
  donneesDe,
  lienPatients,
  lireDateSaisie,
  masqueDateSaisie,
  nettoyerTexte,
  validerPatient,
  type ErreursPatient,
} from "@/lib/patients";
import { digitsOnly, estTelephoneAffiche, formatInternational } from "@/lib/phone";
import { useEnLigne } from "@/lib/query/en-ligne";
import { retourAvecPatient } from "@/lib/prise-rdv";
import { useCreerPatient, useModifierPatient } from "@/lib/query/mutations";
import { requetes } from "@/lib/query/requetes";
import {
  CHAMPS_PATIENT,
  MOTIF_DOUBLON_LIBELLES,
  SEXES,
  type ChampPatient,
  type ChangementChamp,
  type DonneesPatient,
  type DoublonPatient,
  type Patient,
  type Sexe,
} from "@/lib/types";
import { ErreurFiche } from "./FichePatient";

/*
 * Formulaire d'un dossier patient : création (P-Mobile 04) et modification (PF-Bureau, BL-FormPatient).
 * Secrétaire et Admin seulement (layout `(edition)`). Champs : nom, prénoms, sexe, date de naissance (jj/mm/aaaa),
 * téléphone (+225, 10 chiffres, préfixes 01, 05, 07, 21, 25, 27 ; au-delà de 10 chiffres, la saisie reste visible
 * et est refusée), adresse facultative. Mêmes règles que le serveur (`lib/patients.ts`).
 * Réponses du serveur :
 * - 409 `doublon-possible` : patients ressemblants, liens vers leur fiche, « Créer / Enregistrer quand même » ;
 * - 409 `version-perimee` (modification) : la fiche est rechargée, la saisie conservée, les valeurs changées
 *   sur l'autre poste sont montrées ; « Enregistrer mes valeurs » ou « Reprendre la version à jour » ;
 * - 400 : messages par champ ; autre échec : toast « Réessayer », saisie conservée.
 */

type Saisie = { nom: string; prenoms: string; sexe: Sexe | null; date: string; telephone: string; adresse: string };

const SAISIE_VIDE: Saisie = { nom: "", prenoms: "", sexe: null, date: "", telephone: "", adresse: "" };

const OPTIONS_SEXE = SEXES.map((s) => ({ value: s, label: s }));

function saisieDe(p: Patient | null): Saisie {
  if (!p) return SAISIE_VIDE;
  return { nom: p.nom, prenoms: p.prenoms, sexe: p.sexe, date: dateSaisie(p.dateNaissance), telephone: digitsOnly(p.telephone), adresse: p.adresse ?? "" };
}

/** Contrôle complet de la saisie : données prêtes à envoyer, ou messages par champ. */
function verifier(s: Saisie, maintenant: Date): { donnees: DonneesPatient | null; erreurs: ErreursPatient } {
  const date = lireDateSaisie(s.date, maintenant);
  const v = validerPatient({ ...s, dateNaissance: date.ok ? date.iso : "" }, maintenant);
  const erreurs: ErreursPatient = v.ok ? {} : { ...v.erreurs };
  if (!date.ok) erreurs.dateNaissance = date.erreur;
  return { donnees: v.ok && date.ok ? v.donnees : null, erreurs };
}

/**
 * Saisie en cours sous forme de dossier, même incomplète (récapitulatif « Modifications en cours ») :
 * date lue si possible, sinon le texte saisi ; téléphone en chiffres locaux.
 */
function brouillon(s: Saisie, maintenant: Date): DonneesPatient {
  const date = lireDateSaisie(s.date, maintenant);
  return {
    nom: nettoyerTexte(s.nom),
    prenoms: nettoyerTexte(s.prenoms),
    sexe: (s.sexe ?? "") as Sexe,
    dateNaissance: date.ok ? date.iso : s.date.trim(),
    telephone: s.telephone,
    adresse: nettoyerTexte(s.adresse) || null,
  };
}

/** Valeur d'un récapitulatif : un numéro de téléphone n'est jamais coupé. */
function Valeur({ texte, className }: { texte: string | null; className?: string }) {
  if (texte === null) return <span className={cn("italic", className)}>vide</span>;
  return <span className={cn(estTelephoneAffiche(texte) && "whitespace-nowrap", "break-words", className)}>{texte}</span>;
}

/** Liste « Libellé : avant → après » (récapitulatif, conflit de version). */
function ListeChangements({ changements, avecAvant = true }: { changements: ChangementChamp[]; avecAvant?: boolean }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {changements.map((c) => (
        <li key={c.champ} className="text-corps">
          <span className="block text-detail font-bold uppercase tracking-wider text-texte-2">{c.libelle}</span>
          {avecAvant && (
            <>
              <del className="text-texte-2">
                <Valeur texte={c.avant} />
              </del>
              <span aria-hidden="true"> → </span>
              <span className="sr-only">devient</span>{" "}
            </>
          )}
          <Valeur texte={c.apres} className="font-bold" />
        </li>
      ))}
    </ul>
  );
}

/** Message d'erreur sous le choix du sexe (mêmes classes que celui de `Field`, qui ne couvre pas un groupe de choix). */
function ErreurGroupe({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-1.5 flex items-start gap-1.5 text-detail text-danger">
      <Icon name="alert" size={16} strokeWidth={2.2} className="mt-px" />
      {children}
    </p>
  );
}

/** Doublons possibles renvoyés par le serveur (409), avec un lien vers chaque fiche. */
function AvertissementDoublons({
  doublons,
  creation,
  enCours,
  onConfirmer,
  onCorriger,
}: {
  doublons: DoublonPatient[];
  creation: boolean;
  enCours: boolean;
  onConfirmer: () => void;
  onCorriger: () => void;
}) {
  const titre = useRef<HTMLParagraphElement>(null);
  useEffect(() => titre.current?.focus(), []);
  return (
    <Notice ton="info" icon="warning">
      <p ref={titre} tabIndex={-1} className="font-bold outline-none">
        {doublons.length > 1 ? "Ces patients existent peut-être déjà" : "Ce patient existe peut-être déjà"}
      </p>
      <p>Ouvrez la fiche pour vérifier avant d’enregistrer.</p>
      <ul className="my-2.5 flex flex-col gap-2">
        {doublons.map((d) => (
          <li key={d.id}>
            <Link href={lienPatients({ patient: d.id })} className="block rounded-carte bg-surface px-3.5 py-2.5 text-encre shadow-[inset_0_0_0_1px_var(--filet)] hover:bg-lin/50">
              <span className="block break-words font-bold leading-tight text-action underline underline-offset-2">{nomPatient(d)}</span>
              <span className="block text-detail text-texte-2">
                n° {d.numeroDossier} · {d.sexe === "Femme" ? "née" : "né"} le {dateSaisie(d.dateNaissance)} ·{" "}
                <span className="whitespace-nowrap">{formatInternational(d.telephone)}</span>
              </span>
              <span className="block text-detail font-semibold text-texte-3">
                {d.motifs.map((m) => MOTIF_DOUBLON_LIBELLES[m]).join(" ; ").replace(/^./, (c) => c.toUpperCase())}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button variant="principal" size="sm" loading={enCours} loadingLabel="Enregistrement…" onClick={onConfirmer}>
          {creation ? "Créer quand même" : "Enregistrer quand même"}
        </Button>
        <Button variant="secondaire" size="sm" onClick={onCorriger}>
          Corriger la saisie
        </Button>
      </div>
    </Notice>
  );
}

/** Conflit de version : la fiche a changé sur un autre poste pendant la saisie. */
function AvertissementConflit({
  changements,
  enCours,
  onEnregistrer,
  onReprendre,
}: {
  changements: ChangementChamp[];
  enCours: boolean;
  onEnregistrer: () => void;
  onReprendre: () => void;
}) {
  const titre = useRef<HTMLParagraphElement>(null);
  useEffect(() => titre.current?.focus(), []);
  return (
    <Notice ton="erreur">
      <p ref={titre} tabIndex={-1} className="font-bold outline-none">
        Ce dossier vient d’être modifié sur un autre poste.
      </p>
      {changements.length > 0 && (
        <div className="my-2.5">
          <p className="mb-1.5">Valeurs enregistrées entre-temps :</p>
          <ListeChangements changements={changements} avecAvant={false} />
        </div>
      )}
      <p>
        Les champs que vous n’avez pas touchés ont repris ces valeurs ; vos modifications sont conservées. Enregistrez, ou reprenez la version
        à jour sans vos modifications.
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button variant="principal" size="sm" loading={enCours} loadingLabel="Enregistrement…" onClick={onEnregistrer}>
          Enregistrer mes valeurs
        </Button>
        <Button variant="secondaire" size="sm" onClick={onReprendre}>
          Reprendre la version à jour
        </Button>
      </div>
    </Notice>
  );
}

function Formulaire({
  patient,
  recharger,
  retour = null,
}: {
  patient: Patient | null;
  recharger: () => Promise<Patient | undefined>;
  /** Création lancée depuis la prise de RDV : on y revient avec le nouveau patient (et « Annuler » y ramène). */
  retour?: string | null;
}) {
  const router = useRouter();
  const maintenant = useMaintenant();
  const enLigne = useEnLigne();
  const { show } = useToast();
  const creer = useCreerPatient();
  const modifier = useModifierPatient();

  const [base, setBase] = useState(patient);
  const [saisie, setSaisie] = useState<Saisie>(() => saisieDe(patient));
  const [vus, setVus] = useState<ReadonlySet<ChampPatient>>(new Set());
  const [essaye, setEssaye] = useState(false);
  const [erreursServeur, setErreursServeur] = useState<ErreursPatient>({});
  const [doublons, setDoublons] = useState<DoublonPatient[] | null>(null);
  const [conflit, setConflit] = useState<ChangementChamp[] | null>(null);
  const [tentative, setTentative] = useState(0);
  const formulaire = useRef<HTMLFormElement>(null);

  const creation = base === null;
  const enCours = creer.isPending || modifier.isPending;
  const { donnees, erreurs } = verifier(saisie, maintenant);
  const affichees: ErreursPatient = { ...erreursServeur };
  for (const champ of CHAMPS_PATIENT) {
    if (erreurs[champ] && (essaye || vus.has(champ))) affichees[champ] = erreurs[champ];
  }
  const enCoursDeSaisie = brouillon(saisie, maintenant);
  const recapitulatif = base ? diffPatient(donneesDe(base), enCoursDeSaisie).changements : [];
  const sansChangement = !creation && recapitulatif.length === 0;
  const date = lireDateSaisie(saisie.date, maintenant);
  const lienAnnuler = base ? lienPatients({ patient: base.id }) : (retour ?? ROUTE_PATIENTS);
  const libelleEnregistrer = creation ? "Enregistrer le patient" : "Enregistrer les modifications";

  // Après un essai refusé : focus sur le premier champ en erreur (ordre du formulaire).
  useEffect(() => {
    if (tentative === 0) return;
    formulaire.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalide] input')?.focus();
  }, [tentative]);

  const changer = <K extends keyof Saisie>(champ: K, valeur: Saisie[K]) => {
    setSaisie((s) => ({ ...s, [champ]: valeur }));
    const cle = champ === "date" ? "dateNaissance" : (champ as ChampPatient);
    setErreursServeur((e) => (cle in e ? Object.fromEntries(Object.entries(e).filter(([c]) => c !== cle)) : e));
    setDoublons(null);
  };
  const quitter = (champ: ChampPatient) => setVus((v) => new Set(v).add(champ));

  async function enregistrer(confirmes: string[] = []) {
    setEssaye(true);
    if (!donnees) {
      setTentative((n) => n + 1);
      return;
    }
    try {
      const resultat = base
        ? await modifier.mutateAsync({
            id: base.id,
            version: base.version,
            demande: { ...champsModifies(donneesDe(base), donnees), ...(confirmes.length ? { doublonsConfirmes: confirmes } : {}) },
          })
        : await creer.mutateAsync({ ...donnees, ...(confirmes.length ? { doublonsConfirmes: confirmes } : {}) });
      show({ kind: "succes", message: base ? `Dossier de ${nomPatient(resultat)} modifié.` : `Dossier de ${nomPatient(resultat)} créé.` });
      router.push((!base && retourAvecPatient(retour, resultat.id)) || lienPatients({ patient: resultat.id }));
    } catch (erreur) {
      if (erreur instanceof ApiError) {
        if (erreur.doublonPossible) {
          setDoublons(erreur.problem.doublons ?? []);
          return;
        }
        if (erreur.versionPerimee && base) {
          const aJour = await recharger().catch(() => undefined);
          if (aJour) {
            // Fusion : un champ que l'utilisateur n'a pas touché prend la valeur à jour ; ses propres changements restent.
            const ancienne = saisieDe(base);
            const nouvelle = saisieDe(aJour);
            setSaisie((s) => fusionnerSurConflit(s, ancienne, nouvelle));
            setConflit(diffPatient(donneesDe(base), donneesDe(aJour)).changements);
            setBase(aJour);
            return;
          }
        }
        if (erreur.status === 400 && erreur.problem.errors) {
          const parChamp: ErreursPatient = {};
          for (const champ of CHAMPS_PATIENT) {
            const message = erreur.problem.errors[champ]?.[0];
            if (message) parChamp[champ] = message;
          }
          setErreursServeur(parChamp);
          setTentative((n) => n + 1);
          return;
        }
        if (erreur.sessionExpiree) return; // retour à la connexion en cours (lib/api.ts)
      }
      show({
        kind: "erreur",
        message: (
          <>
            <strong>Échec de l’enregistrement.</strong> Vos données sont conservées.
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

  const erreurSexeId = "erreur-sexe";

  return (
    <div className="flex flex-wrap items-start gap-6">
      <form
        ref={formulaire}
        noValidate
        onSubmit={onSubmit}
        aria-labelledby="titre-formulaire"
        className="flex min-w-0 flex-[999_1_560px] flex-col gap-5 lg:rounded-panneau lg:bg-surface lg:p-[26px] lg:shadow-[inset_0_0_0_1px_var(--filet)]"
      >
        <h2 className="hidden font-titre text-titre-section font-bold lg:block">Identité et contact</h2>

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
          {doublons && (
            <AvertissementDoublons
              doublons={doublons}
              creation={creation}
              enCours={enCours}
              onConfirmer={() => void enregistrer(doublons.map((d) => d.id))}
              onCorriger={() => {
                setDoublons(null);
                formulaire.current?.querySelector<HTMLElement>("input")?.focus();
              }}
            />
          )}
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-4 lg:gap-x-5 lg:gap-y-5">
          <Field label="Nom" error={affichees.nom}>
            <Input
              value={saisie.nom}
              onChange={(e) => changer("nom", e.target.value)}
              onBlur={() => quitter("nom")}
              autoComplete="family-name"
              autoCapitalize="words"
              maxLength={NOM_MAX}
            />
          </Field>
          <Field label="Prénoms" error={affichees.prenoms}>
            <Input
              value={saisie.prenoms}
              onChange={(e) => changer("prenoms", e.target.value)}
              onBlur={() => quitter("prenoms")}
              autoComplete="given-name"
              autoCapitalize="words"
              maxLength={PRENOMS_MAX}
            />
          </Field>

          <div className="col-span-2 lg:col-span-1" data-invalide={affichees.sexe ? "" : undefined}>
            <RadioCards legend="Sexe" options={OPTIONS_SEXE} value={saisie.sexe} onValueChange={(v) => changer("sexe", v)} className="grid grid-cols-2 gap-2" />
            {affichees.sexe && <ErreurGroupe id={erreurSexeId}>{affichees.sexe}</ErreurGroupe>}
          </div>

          <Field
            label="Date de naissance"
            hint={`Format jj/mm/aaaa${date.ok ? ` · ${formatAge(date.iso, maintenant)}` : ""}`}
            error={affichees.dateNaissance}
            className="col-span-2 lg:col-span-1"
          >
            <Input
              value={saisie.date}
              onChange={(e) => changer("date", masqueDateSaisie(e.target.value))}
              onBlur={() => quitter("dateNaissance")}
              inputMode="numeric"
              autoComplete="bday"
              placeholder="jj/mm/aaaa"
            />
          </Field>

          <Field label="Téléphone" error={affichees.telephone} className="col-span-2 lg:col-span-1">
            <PhoneInput value={saisie.telephone} onValueChange={(v) => changer("telephone", v)} onBlur={() => quitter("telephone")} />
          </Field>

          <Field label="Adresse" optional error={affichees.adresse} className="col-span-2">
            <Input
              value={saisie.adresse}
              onChange={(e) => changer("adresse", e.target.value)}
              onBlur={() => quitter("adresse")}
              autoComplete="street-address"
              maxLength={ADRESSE_MAX}
            />
          </Field>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-end lg:border-t lg:border-filet lg:pt-5">
          {sansChangement && <p className="text-detail text-texte-2 lg:mr-auto">Aucune modification pour l’instant.</p>}
          {/* Sur mobile, « Annuler » est en haut de l'écran. */}
          <div className="hidden lg:block">
            <Link href={lienAnnuler} className={buttonClasses({ variant: "secondaire" })}>
              Annuler
            </Link>
          </div>
          <Button type="submit" variant="principal" size="lg" fullWidth className="lg:w-auto" loading={enCours} loadingLabel="Enregistrement…" disabled={!enLigne || sansChangement}>
            {libelleEnregistrer}
          </Button>
        </div>
      </form>

      <aside aria-label="Récapitulatif" className="hidden min-w-0 flex-[1_1_300px] flex-col gap-4 lg:flex">
        {base && (
          <section aria-labelledby="titre-recapitulatif" className="rounded-bloc bg-surface p-5 shadow-[inset_0_0_0_1px_var(--filet)]">
            <h2 id="titre-recapitulatif" className="mb-3 font-titre text-titre-carte font-bold">
              Modifications en cours
            </h2>
            {recapitulatif.length > 0 ? <ListeChangements changements={recapitulatif} /> : <p className="text-corps text-texte-2">Aucune pour l’instant.</p>}
          </section>
        )}
        <section className="rounded-bloc bg-surface p-5 text-corps text-texte-2 shadow-[inset_0_0_0_1px_var(--filet)]">
          <p>
            {creation ? "La création du dossier est inscrite" : "Chaque modification est inscrite"} au journal d’audit
            {creation ? "." : " avec les valeurs avant et après."} Les champs obligatoires sont le nom, les prénoms, le sexe, la date de naissance
            et le téléphone.
          </p>
        </section>
      </aside>
    </div>
  );
}

/** En-têtes mobile (Annuler, titre) et ordinateur (fil d'Ariane, titre, dossier), puis le formulaire. */
export function EcranFormulairePatient({ patientId, retour = null }: { patientId: string | null; retour?: string | null }) {
  const creation = patientId === null;
  const fiche = useQuery({ ...requetes.patient(patientId ?? ""), enabled: !!patientId });
  const patient = fiche.data ?? null;

  const titre = creation ? "Nouveau patient" : "Modifier le patient";
  const lienAnnuler = patientId ? lienPatients({ patient: patientId }) : (retour ?? ROUTE_PATIENTS);

  let contenu: ReactNode;
  if (creation) {
    contenu = <Formulaire patient={null} recharger={async () => undefined} retour={retour} />;
  } else if (!patientId) {
    contenu = (
      <ErrorState
        title="Aucun patient choisi"
        description="Ouvrez la fiche d’un patient, puis choisissez « Modifier »."
        icon="users"
        action={
          <Link href={ROUTE_PATIENTS} className={buttonClasses({ variant: "secondaire" })}>
            Retour aux patients
          </Link>
        }
      />
    );
  } else if (fiche.isError && !fiche.data) {
    contenu = <ErreurFiche erreur={fiche.error} enCours={fiche.isFetching} onReessayer={() => void fiche.refetch()} lienRetour={ROUTE_PATIENTS} libelleRetour="Retour aux patients" />;
  } else if (!patient) {
    contenu = <SkeletonList rows={6} label="Chargement du dossier…" />;
  } else {
    contenu = <Formulaire key={patient.id} patient={patient} recharger={async () => (await fiche.refetch()).data} />;
  }

  return (
    <main className="flex flex-col pb-10">
      {/* Mobile (P-Mobile 04) : « Annuler » et titre centré. */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 pt-3 lg:hidden">
        <Link href={lienAnnuler} className="inline-flex h-11 items-center justify-self-start font-bold text-action">
          Annuler
        </Link>
        <h1 id="titre-formulaire" className="text-center font-titre text-titre-carte font-bold">
          {titre}
        </h1>
      </div>

      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-4 pt-4 lg:px-10 lg:pt-8">
        {/* Ordinateur (PF-Bureau, BL-FormPatient). */}
        <header className="hidden lg:block">
          <nav aria-label="Fil d’Ariane">
            <ol className="flex flex-wrap items-center gap-1.5 text-detail text-texte-2">
              <li>
                <Link href={ROUTE_PATIENTS} className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-2">
                  Patients
                </Link>
              </li>
              {patient && (
                <>
                  <li aria-hidden="true">›</li>
                  <li className="min-w-0 break-words">
                    <Link href={lienPatients({ patient: patient.id })} className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-2">
                      {nomPatient(patient)}
                    </Link>
                  </li>
                </>
              )}
              <li aria-hidden="true">›</li>
              <li aria-current="page">{creation ? "Nouveau" : "Modifier"}</li>
            </ol>
          </nav>
          <h1 className="font-titre text-titre-page font-extrabold">{titre}</h1>
          {patient && (
            <p className="mt-1 text-corps text-texte-2">
              Dossier n° {patient.numeroDossier} · créé le {formatDateSimple(patient.creeLe)}
            </p>
          )}
        </header>

        {contenu}
      </div>
    </main>
  );
}

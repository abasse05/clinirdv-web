"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DashboardHero } from "@/components/layout/DashboardHero";
import { FloatingActionLink } from "@/components/layout/FloatingAction";
import { AppointmentActions } from "@/components/rdv/AppointmentActions";
import { AppointmentCard, AppointmentCell, ArrivalBadge, ClosedCell, FreeSlot, NextPatientCard, NowLine, PauseRow } from "@/components/rdv/AppointmentCard";
import { CancelledRow, DayCounters, DoctorPresenceRow, compterParStatut } from "@/components/rdv/DaySummary";
import { DayStrip } from "@/components/rdv/DayStrip";
import { Button, buttonClasses } from "@/components/ui/Button";
import { SlotConflict, SlotPicker } from "@/components/rdv/SlotPicker";
import { AuditDiff, AuditRow } from "@/components/audit/AuditDiff";
import { BarList, Histogram } from "@/components/stats/Charts";
import { Avatar } from "@/components/ui/Avatar";
import { StatTile } from "@/components/ui/StatTile";
import { Chip, Segmented } from "@/components/ui/Segmented";
import { Stepper } from "@/components/ui/Stepper";
import { useToast } from "@/components/ui/Toast";
import { AUDIT_DEMO, JOUR_DEMO, MAINTENANT_DEMO, MEDECINS, RDV_DU_JOUR, SESSIONS, creneauxDemo } from "@/lib/demo";
import {
  formatBarreHeure,
  formatBarreJour,
  formatBarreSemaine,
  formatDateLongue,
  formatDateTitre,
  formatHeure,
  nomMedecin,
  nomPatient,
} from "@/lib/format";
import { jourDeSemaine } from "@/lib/horloge";
import { MOTIF_ANNULATION_LIBELLES, type RendezVous } from "@/lib/types";

type RoleDemo = keyof typeof SESSIONS;

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-panneau bg-fond p-5 shadow-[inset_0_0_0_1px_var(--filet)] sm:p-7">
      <div>
        <h2 id={id} className="font-titre text-titre-section font-extrabold leading-normal tracking-tight">
          {title}
        </h2>
        {description && <p className="mt-1 text-detail text-texte-2">{description}</p>}
      </div>
      {children}
    </section>
  );
}

const JOURS = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"];
const COMPTES = [12, 9, 11, 8, 10, 4];
const ETAPES = ["Patient", "Médecin", "Date et créneau", "Motif", "Confirmation"];

/* Vue d'ensemble (admin) : valeurs de la maquette AD-Bureau ; heures et semaines tirées des données de démo. */
const HISTOGRAMMES_KIT = [
  {
    titre: "RDV par jour",
    enTete: "Jour",
    colonnes: [14, 13, 12, 11, 13, 5].map((valeur, i) => {
      const b = formatBarreJour(JOURS[i]);
      return { cle: JOURS[i], libelle: b.libelle, libelleCourt: b.court, libelleLong: i === 0 ? `${b.long} (aujourd’hui)` : b.long, valeur, misEnAvant: i === 0 };
    }),
  },
  {
    titre: "RDV par heure",
    enTete: "Heure",
    colonnes: [3, 4, 3, 2, 0, 0, 3, 2, 2].map((valeur, i) => {
      const b = formatBarreHeure(`${String(8 + i).padStart(2, "0")}:00`);
      return { cle: b.libelle, libelle: b.libelle, libelleCourt: b.court, libelleLong: i === 1 ? `${b.long} (heure en cours)` : b.long, valeur, misEnAvant: i === 1 };
    }),
  },
  {
    titre: "RDV par semaine",
    enTete: "Semaine",
    colonnes: (
      [
        [49, "2026-12-01", "2026-12-05", 48],
        [50, "2026-12-07", "2026-12-12", 69],
        [51, "2026-12-14", "2026-12-19", 37],
        [52, "2026-12-21", "2026-12-26", 0],
        [53, "2026-12-28", "2026-12-31", 0],
      ] as const
    ).map(([numero, du, au, valeur]) => {
      const b = formatBarreSemaine(numero, du, au);
      return { cle: b.libelle, libelle: b.libelle, libelleLong: numero === 50 ? `${b.long} (semaine en cours)` : b.long, valeur, misEnAvant: numero === 50 };
    }),
  },
];

const ACTIVITE_KIT: [string, number, number][] = [
  ["Dr N’Guessan Paul", 22, 2],
  ["Dr Koné Mariam", 16, 2],
  ["Dr Bamba Fatou", 14, 1],
  ["Dr Yao Kouadio", 11, 1],
  ["Dr Kambiré Désiré", 5, 0],
];

const AUDIT_RECENT_KIT = [...AUDIT_DEMO].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

export default function KitMetierPage() {
  const { show } = useToast();
  const [role, setRole] = useState<RoleDemo>("secretaire");
  const [jour, setJour] = useState(JOURS[0]);
  const [rdvs, setRdvs] = useState<RendezVous[]>(RDV_DU_JOUR);
  const [selection, setSelection] = useState<string>(() => (RDV_DU_JOUR.find((r) => new Date(r.debut) > MAINTENANT_DEMO) ?? RDV_DU_JOUR[0]).id);
  const [creneau, setCreneau] = useState<string | null>("2026-12-08T10:00:00Z");
  const [etape, setEtape] = useState(2);
  const [auditSel, setAuditSel] = useState(AUDIT_DEMO[0].id);
  const [specialite, setSpecialite] = useState("Toutes");

  const rdvSel = rdvs.find((r) => r.id === selection) ?? rdvs[0];
  const creneaux = useMemo(() => creneauxDemo(), []);
  const proposes = creneaux.filter((c) => c.disponible).slice(2, 6);

  function changerStatut(id: string, statut: RendezVous["statut"], extra: Partial<RendezVous> = {}) {
    const avant = rdvs.find((r) => r.id === id);
    if (!avant) return;
    setRdvs((list) => list.map((r) => (r.id === id ? { ...r, statut, ...extra } : r)));
    show({
      message: (
        <>
          <strong>
            {avant.patient.nom} {avant.patient.prenoms}
          </strong>{" "}
          : statut mis à jour.
        </>
      ),
      action: { label: "Annuler", onAction: () => setRdvs((list) => list.map((r) => (r.id === id ? avant : r))) },
    });
  }

  /* Tableau de bord du secrétariat : mêmes calculs que l'écran (démonstration locale, sans serveur). */
  const compteurs = compterParStatut(rdvs);
  const arrivant = rdvs.find((r) => r.statut === "Planifie" && !r.arriveLe && new Date(r.fin) > MAINTENANT_DEMO);
  /** Nom long de test : il passe sur deux lignes, jamais tronqué (CLAUDE.md, « Typographie »). */
  const arrivantNomLong = arrivant && {
    ...arrivant,
    id: `${arrivant.id}-nom-long`,
    patient: { ...arrivant.patient, nom: "N’Guessan", prenoms: "Kouassi Affoué Marie-Laure" },
  };
  const ensuite = rdvs.filter((r) => r.statut === "Planifie" && new Date(r.fin) > MAINTENANT_DEMO && r.id !== arrivant?.id).slice(0, 3);
  const annulations = rdvs.filter((r) => r.statut === "Annule");
  const presents = MEDECINS.filter((m) => m.actif && m.horaires.some((h) => h.jour === jourDeSemaine(JOUR_DEMO))).map((m) => ({
    medecin: m,
    nombreRdv: rdvs.filter((r) => r.medecin.id === m.id && r.statut !== "Annule").length,
  }));

  function noterArrivee(rdv: RendezVous) {
    setRdvs((list) => list.map((r) => (r.id === rdv.id ? { ...r, arriveLe: MAINTENANT_DEMO.toISOString() } : r)));
    show({
      message: (
        <>
          <strong>{nomPatient(rdv.patient)}</strong> est en salle d’attente.
        </>
      ),
      action: { label: "Annuler", onAction: () => setRdvs((list) => list.map((r) => (r.id === rdv.id ? { ...r, arriveLe: null } : r))) },
    });
  }

  /* Journée du médecin (Dr N'Guessan) : ses RDV, ses créneaux libres et sa pause, d'après ses horaires du jour. */
  const medecinDemo = MEDECINS[0];
  const journeeMedecin = useMemo(() => construireJourneeKit(rdvs, medecinDemo), [rdvs, medecinDemo]);
  const rdvsMedecin = rdvs.filter((r) => r.medecin.id === medecinDemo.id);
  const prochainMedecin = rdvsMedecin.find((r) => r.statut === "Planifie" && new Date(r.fin) > MAINTENANT_DEMO);
  const tuilesMedecin = [
    { valeur: rdvsMedecin.filter((r) => r.statut === "Honore").length, libelle: "honorés" },
    { valeur: rdvsMedecin.filter((r) => r.statut === "Planifie").length, libelle: "restants" },
    { valeur: rdvsMedecin.filter((r) => r.statut === "Absent" || r.statut === "Annule").length, libelle: "absent · annulé" },
  ];

  const avantMidi = rdvs.filter((r) => new Date(r.debut).getUTCHours() < 12);
  const apresMidi = rdvs.filter((r) => new Date(r.debut).getUTCHours() >= 12);
  /** Premier RDV après « maintenant » : la ligne « Maintenant » se place juste avant. */
  const apresMaintenant = rdvs.find((r) => new Date(r.debut) > MAINTENANT_DEMO)?.id;

  return (
    <AppShell session={SESSIONS[role]} pathname="/" onLogout={() => show({ message: "Déconnexion (démonstration)." })}>
      <main className="mx-auto flex min-w-0 max-w-6xl flex-col gap-6 px-4 py-7 sm:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-detail font-semibold text-texte-2">
              <Link href="/kit" className="text-action underline-offset-2 hover:underline">
                Kit de base
              </Link>{" "}
              › Composants métier
            </p>
            <h1 className="mt-1 font-titre text-titre-ecran font-extrabold lg:text-titre-page">Composants métier</h1>
            <p className="mt-1 text-detail text-texte-2">
              Données de démonstration : {formatDateLongue(MAINTENANT_DEMO)}, {formatHeure(MAINTENANT_DEMO)}.
            </p>
          </div>
          <Segmented
            label="Rôle de la session"
            value={role}
            onValueChange={setRole}
            options={[
              { value: "secretaire", label: "Secrétaire" },
              { value: "medecin", label: "Médecin" },
              { value: "admin", label: "Admin" },
            ]}
          />
        </header>
        <p className="-mt-3 text-detail text-texte-2">
          La barre latérale (ordinateur) et la barre d’onglets (mobile) changent selon le rôle choisi.
        </p>

        <Section id="journee" title="Journée et cartes de rendez-vous" description="Barre de jours, ligne « Maintenant », créneaux libres, pause, statuts.">
          <DayStrip days={JOURS.map((d, i) => ({ date: d, count: COMPTES[i] }))} value={jour} onValueChange={setJour} />
          <div className="flex flex-wrap gap-2">
            {["Toutes", "Médecine générale", "Pédiatrie", "Gynécologie", "Cardiologie"].map((s) => (
              <Chip key={s} pressed={specialite === s} onClick={() => setSpecialite(s)}>
                {s}
              </Chip>
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-[1fr_380px] [&>*]:min-w-0">
            <div className="flex flex-col gap-2">
              {avantMidi.map((r) => (
                <div key={r.id} className="contents">
                  {r.id === apresMaintenant && <NowLine heure={formatHeure(MAINTENANT_DEMO)} />}
                  <AppointmentCard rdv={r} selected={r.id === selection} onSelect={(x) => setSelection(x.id)} point={role === "medecin" ? "motif" : "medecin"} />
                </div>
              ))}
              <FreeSlot heure="11h30" onSelect={() => show({ message: "Ouverture de la prise de RDV à 11h30 (démonstration)." })} />
              <PauseRow debut="12h00" fin="14h00" />
              {apresMidi.map((r) => (
                <AppointmentCard key={r.id} rdv={r} selected={r.id === selection} onSelect={(x) => setSelection(x.id)} />
              ))}
            </div>
            <div className="flex flex-col gap-3 rounded-panneau bg-surface p-5 shadow-[inset_0_0_0_1px_var(--filet)]">
              <p className="text-detail font-bold uppercase tracking-wider text-texte-2">Rendez-vous sélectionné</p>
              <p className="font-titre text-chiffre font-extrabold">{formatHeure(rdvSel.debut)}</p>
              <p className="flex items-center gap-3">
                <Avatar nom={`${rdvSel.patient.nom} ${rdvSel.patient.prenoms}`} />
                <span>
                  <span className="block font-bold">
                    {rdvSel.patient.nom} {rdvSel.patient.prenoms}
                  </span>
                  <span className="block text-detail text-texte-2">
                    {nomMedecin(rdvSel.medecin)} · {rdvSel.motif}
                  </span>
                </span>
              </p>
              {rdvSel.motifAnnulation && (
                <p className="rounded-2xl bg-annule-bg px-3 py-2 text-corps text-annule-fg">
                  Annulé : {MOTIF_ANNULATION_LIBELLES[rdvSel.motifAnnulation]}
                  {rdvSel.commentaireAnnulation ? ` — ${rdvSel.commentaireAnnulation}` : ""}
                </p>
              )}
              <AppointmentActions
                rdv={rdvSel}
                onHonorer={() => changerStatut(rdvSel.id, "Honore")}
                onAbsent={() => changerStatut(rdvSel.id, "Absent")}
                onReprogrammer={() => show({ message: "Ouverture de l’assistant en mode reprogrammation (démonstration)." })}
                onAnnuler={(d) => changerStatut(rdvSel.id, "Annule", { motifAnnulation: d.motif, commentaireAnnulation: d.commentaire })}
              />
            </div>
          </div>
        </Section>

        {prochainMedecin && (
          <Section
            id="medecin"
            title="Ma journée du médecin"
            description="M-Mobile : en-tête sans chiffre, carte-lien NextPatientCard « entete », tuiles StatTile voile sm, lignes « carte ». M-Bureau : NextPatientCard « empilee » avec complément et actions sans « Reprogrammer », StatTile md, lignes « colonnes » sans colonne médecin. Créneaux libres non réservables et pause."
          >
            <div className="grid gap-6 lg:grid-cols-[390px_1fr] [&>*]:min-w-0">
              <div className="overflow-hidden rounded-panneau shadow-[inset_0_0_0_1px_var(--filet)]">
                <DashboardHero jour={JOUR_DEMO} utilisateur={SESSIONS.medecin.nomComplet} salutation={`Bonjour Dr ${medecinDemo.nom}`}>
                  <NextPatientCard rdv={prochainMedecin} maintenant={MAINTENANT_DEMO} disposition="entete" href="#medecin" />
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {tuilesMedecin.map((t) => (
                      <StatTile key={t.libelle} ton="voile" taille="sm" valeur={t.valeur} libelle={t.libelle.replace(" · ", " / ")} />
                    ))}
                  </div>
                </DashboardHero>
                <div className="flex flex-col gap-2 px-4 pb-5 pt-3.5">
                  <h3 className="mx-1 mb-0.5 mt-1 font-titre text-titre-section font-bold leading-normal">Ma journée</h3>
                  {journeeMedecin.map((e) =>
                    e.type === "rdv" ? (
                      <AppointmentCard key={e.rdv.id} rdv={e.rdv} point="motif" onSelect={(x) => setSelection(x.id)} />
                    ) : e.type === "libre" ? (
                      <FreeSlot key={`libre-${e.heure}`} heure={e.heure} reservable={false} />
                    ) : e.type === "pause" ? (
                      <PauseRow key="pause" debut={e.debut} fin={e.fin} />
                    ) : (
                      <NowLine key="maintenant" heure={formatHeure(MAINTENANT_DEMO)} />
                    ),
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-6">
                <div>
                  <p className="text-corps font-semibold text-texte-2">
                    {formatDateTitre(JOUR_DEMO)} · {formatHeure(MAINTENANT_DEMO)}
                  </p>
                  <p className="mt-1 font-titre text-titre-page font-extrabold leading-none">Bonjour Dr {medecinDemo.nom}.</p>
                </div>
                <NextPatientCard
                  rdv={prochainMedecin}
                  maintenant={MAINTENANT_DEMO}
                  complement={
                    <>
                      Dernière visite : 12 août 2026 ·{" "}
                      <a href="#medecin" className="font-semibold text-action underline underline-offset-2">
                        fiche patient
                      </a>
                    </>
                  }
                  actions={
                    <AppointmentActions
                      rdv={prochainMedecin}
                      disposition="ligne"
                      onHonorer={() => changerStatut(prochainMedecin.id, "Honore")}
                      onAbsent={() => changerStatut(prochainMedecin.id, "Absent")}
                      onAnnuler={(d) => changerStatut(prochainMedecin.id, "Annule", { motifAnnulation: d.motif, commentaireAnnulation: d.commentaire })}
                    />
                  }
                />
                <div className="grid grid-cols-3 gap-3">
                  {tuilesMedecin.map((t, i) => (
                    <StatTile key={t.libelle} ton={i === 0 ? "structure" : "surface"} valeur={t.valeur} libelle={t.libelle} />
                  ))}
                </div>
                <p className="text-corps leading-normal text-texte-2">
                  Vous ne voyez que vos propres patients et rendez-vous. Pour prendre un nouveau RDV, adressez-vous au secrétariat.
                </p>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-titre text-titre-section font-bold leading-normal">Ma journée</h3>
                    <span className="text-detail text-texte-2">
                      {rdvsMedecin.length} RDV · {journeeMedecin.filter((e) => e.type === "libre").length} créneaux libres
                    </span>
                  </div>
                  {journeeMedecin.map((e) =>
                    e.type === "rdv" ? (
                      <AppointmentCard
                        key={e.rdv.id}
                        rdv={e.rdv}
                        disposition="colonnes"
                        point="motif"
                        selected={e.rdv.id === prochainMedecin.id}
                        onSelect={(x) => setSelection(x.id)}
                      />
                    ) : e.type === "libre" ? (
                      <FreeSlot key={`libre-${e.heure}`} heure={e.heure} reservable={false} disposition="colonnes" />
                    ) : e.type === "pause" ? (
                      <PauseRow key="pause" debut={e.debut} fin={e.fin} />
                    ) : (
                      <NowLine key="maintenant" heure={formatHeure(MAINTENANT_DEMO)} />
                    ),
                  )}
                </div>
              </div>
            </div>
          </Section>
        )}

        <Section
          id="secretariat"
          title="Tableau de bord du secrétariat"
          description="En-tête mobile, compteurs du jour, prochain arrivant, arrivée en salle d’attente, annulations, médecins présents. Le bouton flottant « Nouveau RDV » n’apparaît que sous 1024 px."
        >
          <div className="grid gap-6 lg:grid-cols-[390px_1fr] [&>*]:min-w-0">
            <div className="overflow-hidden rounded-panneau shadow-[inset_0_0_0_1px_var(--filet)]">
              <DashboardHero
                jour={JOUR_DEMO}
                utilisateur={SESSIONS.secretaire.nomComplet}
                salutation="Bonjour Adjoua,"
                chiffre={rdvs.length}
                libelle="rendez-vous aujourd’hui"
              >
                <DayCounters compteurs={compteurs} surface="structure" />
              </DashboardHero>
              <p className="p-4 text-detail text-texte-2">DashboardHero + DayCounters (surface structure) · mobile</p>
            </div>
            <div className="flex flex-col gap-4">
              <section aria-label="Chiffres du jour" className="flex flex-col justify-between gap-3.5 rounded-panneau bg-structure px-7 py-[26px] text-sur-structure">
                <p>
                  <span className="font-titre text-chiffre-geant font-extrabold leading-none">{rdvs.length}</span>
                  <span className="ml-2 font-semibold">rendez-vous aujourd’hui</span>
                </p>
                <DayCounters compteurs={compteurs} surface="structure" />
              </section>
              <div className="flex flex-col gap-2">
                <p className="text-detail font-bold uppercase tracking-wider text-texte-2">Surface claire</p>
                <DayCounters compteurs={compteurs} />
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-detail font-bold uppercase tracking-wider text-texte-2">Arrivée en salle d’attente</p>
                <ArrivalBadge arriveLe="2026-12-07T09:28:00Z" className="self-start" />
              </div>
            </div>
          </div>

          {arrivant ? (
            <div className="flex flex-col gap-4">
              <p className="text-detail font-bold uppercase tracking-wider text-texte-2">NextPatientCard · disposition « colonnes » (ordinateur)</p>
              <NextPatientCard
                rdv={arrivant}
                maintenant={MAINTENANT_DEMO}
                titre="Prochain arrivant"
                detail="medecin"
                disposition="colonnes"
                telephone
                actions={
                  <>
                    <Button variant="structure" size="sm" onClick={() => noterArrivee(arrivant)}>
                      Patient arrivé
                    </Button>
                    <a href={`tel:${arrivant.patient.telephone}`} className={buttonClasses({ variant: "contour", size: "sm" })}>
                      Appeler
                    </a>
                  </>
                }
              />
              <p className="text-detail font-bold uppercase tracking-wider text-texte-2">NextPatientCard · disposition « compacte » (mobile, sans action)</p>
              <NextPatientCard
                rdv={arrivant}
                maintenant={MAINTENANT_DEMO}
                titre="Prochain arrivant"
                detail="medecin"
                disposition="compacte"
                className="max-w-[390px]"
              />
              <p className="text-detail font-bold uppercase tracking-wider text-texte-2">
                Nom long · « colonnes » dans la rangée C-Bureau-Tableau (empilée sous 508 px de carte), « entete » sur fond structure
              </p>
              <div className="flex flex-wrap gap-[18px]">
                <NextPatientCard
                  rdv={arrivantNomLong!}
                  maintenant={MAINTENANT_DEMO}
                  titre="Prochain arrivant"
                  detail="medecin"
                  disposition="colonnes"
                  telephone
                  className="min-w-0 flex-[2_1_420px]"
                  actions={
                    <Button variant="structure" size="sm">
                      Patient arrivé
                    </Button>
                  }
                />
                <section
                  aria-label="Chiffres du jour (nom long)"
                  className="flex min-w-0 flex-[1_1_280px] flex-col justify-between gap-3.5 rounded-panneau bg-structure px-7 py-[26px] text-sur-structure"
                >
                  <p>
                    <span className="font-titre text-chiffre-geant font-extrabold leading-none">{rdvs.length}</span>
                    <span className="ml-2 font-semibold">rendez-vous aujourd’hui</span>
                  </p>
                  <DayCounters compteurs={compteurs} surface="structure" />
                </section>
              </div>
              <div className="max-w-[390px] rounded-panneau bg-structure p-[22px]">
                <NextPatientCard rdv={arrivantNomLong!} maintenant={MAINTENANT_DEMO} disposition="entete" href="#secretariat" />
              </div>
            </div>
          ) : (
            <p className="text-corps text-texte-2">Plus aucun patient attendu aujourd’hui.</p>
          )}

          <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr] [&>*]:min-w-0">
            <div className="flex flex-col gap-3.5">
              <h3 className="font-titre text-titre-section font-bold">Ensuite · AppointmentCard « compacte » (mobile)</h3>
              {[...ensuite, ...(arrivantNomLong ? [arrivantNomLong] : [])].map((r) => (
                <AppointmentCard key={r.id} rdv={r} disposition="compacte" onSelect={(x) => setSelection(x.id)} />
              ))}
              <p className="text-detail text-texte-2">Après « Patient arrivé », la carte passe au patient suivant et la ligne affiche l’arrivée.</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <h3 className="mb-1.5 font-titre text-titre-section font-bold">La journée · AppointmentCard « colonnes » (ordinateur)</h3>
              {[...rdvs.slice(0, 6), ...(arrivantNomLong ? [arrivantNomLong] : [])].map((r) => (
                <AppointmentCard key={r.id} rdv={r} disposition="colonnes" onSelect={(x) => setSelection(x.id)} />
              ))}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
            <div className="flex flex-col gap-2">
              <h3 className="font-titre text-titre-section font-bold">Annulations du jour · cartes (mobile)</h3>
              <ul className="flex flex-col gap-2">
                {annulations.map((r) => (
                  <li key={r.id}>
                    <CancelledRow rdv={r} />
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-4">
              <section aria-labelledby="kit-annulations" className="rounded-panneau bg-surface p-[22px] shadow-[inset_0_0_0_1px_var(--filet)]">
                <h3 id="kit-annulations" className="mb-2.5 font-titre text-titre-section font-bold">
                  Annulations du jour · lignes (ordinateur)
                </h3>
                <ul>
                  {annulations.map((r) => (
                    <li key={r.id}>
                      <CancelledRow rdv={r} presentation="ligne" />
                    </li>
                  ))}
                </ul>
              </section>
              <section aria-labelledby="kit-presents" className="rounded-panneau bg-surface p-[22px] shadow-[inset_0_0_0_1px_var(--filet)]">
                <h3 id="kit-presents" className="mb-2.5 font-titre text-titre-section font-bold">
                  Médecins présents
                </h3>
                <ul>
                  {presents.map(({ medecin, nombreRdv }) => (
                    <li key={medecin.id}>
                      <DoctorPresenceRow medecin={medecin} nombreRdv={nombreRdv} />
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
          <FloatingActionLink href="#secretariat" label="Nouveau RDV" labelAccessible="Nouveau RDV : prendre un rendez-vous" />
        </Section>

        <Section
          id="semaine"
          title="Cellules de la vue semaine"
          description="Hauteur variable : un nom long agrandit la cellule. Créneau libre (« cellule », réservable ou non) et heure sans consultation (ClosedCell)."
        >
          <div className="grid grid-cols-2 items-start gap-2 sm:grid-cols-4">
            {rdvs.slice(0, 4).map((r) => (
              <AppointmentCell key={r.id} rdv={r} selected={r.id === selection} onSelect={(x) => setSelection(x.id)} />
            ))}
            <FreeSlot
              disposition="cellule"
              label="Réserver le créneau du mardi 8 décembre à 11h30"
              onSelect={() => show({ message: "Ouverture de la prise de RDV à 11h30 (démonstration)." })}
            />
            <FreeSlot disposition="cellule" reservable={false} />
            <ClosedCell />
          </div>
        </Section>

        <Section id="assistant" title="Assistant de prise de rendez-vous" description="Étapes, choix du créneau, conflit 409.">
          <Stepper
            current={etape}
            steps={ETAPES.map((label, i) => ({
              label,
              value: i === 0 ? "Konan Affoué" : i === 1 ? nomMedecin(MEDECINS[0]) : i === 2 && creneau ? `mar. 8 · ${formatHeure(creneau)}` : undefined,
            }))}
          />
          <div className="flex gap-2">
            <button type="button" className="h-10 rounded-xl px-3 text-corps font-bold text-action hover:bg-lin" onClick={() => setEtape((e) => Math.max(0, e - 1))}>
              ← Étape précédente
            </button>
            <button type="button" className="h-10 rounded-xl px-3 text-corps font-bold text-action hover:bg-lin" onClick={() => setEtape((e) => Math.min(ETAPES.length - 1, e + 1))}>
              Étape suivante →
            </button>
          </div>
          <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
            <div>
              <p className="mb-3 font-bold">Mardi 8 décembre · Dr N’Guessan Paul</p>
              <SlotPicker creneaux={creneaux} value={creneau} onValueChange={setCreneau} />
            </div>
            <SlotConflict demande="Mardi 8 décembre à 10h00" proposes={proposes} onChoisir={(d) => setCreneau(d)} />
          </div>
        </Section>

        <Section
          id="vue-ensemble"
          title="Vue d’ensemble (admin)"
          description="AD-Bureau et M-Mobile 05, valeurs de la maquette. Histogram : par jour (Semaine), par heure (Jour), par semaine (Mois), barre mise en avant en action. BarList : activité par médecin. Chaque graphique a un tableau équivalent masqué visuellement pour les lecteurs d’écran. AuditRow « colonnes » (ordinateur) et « compacte » (mobile), en liens vers le journal."
        >
          <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
            {HISTOGRAMMES_KIT.map((h) => (
              <div key={h.titre} className="rounded-panneau bg-surface p-[22px] shadow-[inset_0_0_0_1px_var(--filet)]">
                <h3 className="mb-3.5 font-titre text-titre-section font-bold">{h.titre}</h3>
                <Histogram titre={h.titre} enTeteColonne={h.enTete} colonnes={h.colonnes} />
              </div>
            ))}
            <div className="rounded-panneau bg-surface p-[22px] shadow-[inset_0_0_0_1px_var(--filet)]">
              <h3 className="mb-2 font-titre text-titre-section font-bold">Activité par médecin</h3>
              <BarList
                titre="Activité par médecin, semaine 50"
                enTetes={{ libelle: "Médecin", valeur: "RDV", complement: "Annulés" }}
                formatComplement={(n) => `${n} annul.`}
                lignes={ACTIVITE_KIT.map(([nom, valeur, annules]) => ({ cle: nom, libelle: nom, valeur, complement: annules }))}
              />
            </div>
          </div>
          <div>
            <p className="mb-2 text-detail font-bold uppercase tracking-wider text-texte-2">AuditRow « colonnes » · ordinateur</p>
            <div className="overflow-x-auto">
              <div className="flex min-w-[760px] flex-col">
                {AUDIT_RECENT_KIT.map((e) => (
                  <AuditRow key={e.id} entry={e} disposition="colonnes" href={`/admin/journal?entree=${encodeURIComponent(e.id)}`} />
                ))}
              </div>
            </div>
          </div>
          <div className="max-w-[390px]">
            <p className="mb-2 text-detail font-bold uppercase tracking-wider text-texte-2">AuditRow « compacte » · mobile</p>
            {AUDIT_RECENT_KIT.slice(0, 3).map((e) => (
              <AuditRow key={e.id} entry={e} disposition="compacte" href={`/admin/journal?entree=${encodeURIComponent(e.id)}`} />
            ))}
          </div>
        </Section>

        <Section id="journal" title="Journal d’audit" description="Liste et détail avant / après.">
          <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr] [&>*]:min-w-0">
            <div className="flex flex-col gap-2">
              {AUDIT_DEMO.map((e) => (
                <AuditRow key={e.id} entry={e} selected={e.id === auditSel} onSelect={(x) => setAuditSel(x.id)} />
              ))}
            </div>
            <div className="rounded-panneau bg-fond p-5 shadow-[inset_0_0_0_1px_var(--filet)]">
              <AuditDiff entry={AUDIT_DEMO.find((e) => e.id === auditSel) ?? AUDIT_DEMO[0]} />
            </div>
          </div>
        </Section>
      </main>
    </AppShell>
  );
}

type ElementJourneeKit =
  | { type: "rdv"; rdv: RendezVous }
  | { type: "libre"; heure: string }
  | { type: "pause"; debut: string; fin: string }
  | { type: "maintenant" };

/**
 * Vitrine seulement : journée d'un médecin le jour de démonstration (RDV, créneaux sans RDV, pause entre
 * deux plages, ligne « Maintenant »). L'écran aura son propre calcul (app/(app)/_accueil).
 */
function construireJourneeKit(rdvs: RendezVous[], medecin: (typeof MEDECINS)[number]): ElementJourneeKit[] {
  const enMinutes = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
  const enHeure = (t: number) => `${String(Math.floor(t / 60)).padStart(2, "0")}h${String(t % 60).padStart(2, "0")}`;
  const plages = medecin.horaires.filter((h) => h.jour === jourDeSemaine(JOUR_DEMO));
  const aMoi = rdvs.filter((r) => r.medecin.id === medecin.id);
  const elements: { t: number; e: ElementJourneeKit }[] = aMoi.map((r) => ({ t: enMinutes(formatHeure(r.debut).replace("h", ":")), e: { type: "rdv", rdv: r } }));
  plages.forEach((p, i) => {
    for (let t = enMinutes(p.debut); t + medecin.dureeCreneau <= enMinutes(p.fin); t += medecin.dureeCreneau) {
      if (!aMoi.some((r) => formatHeure(r.debut) === enHeure(t))) elements.push({ t, e: { type: "libre", heure: enHeure(t) } });
    }
    const suivante = plages[i + 1];
    if (suivante) elements.push({ t: enMinutes(p.fin), e: { type: "pause", debut: enHeure(enMinutes(p.fin)), fin: enHeure(enMinutes(suivante.debut)) } });
  });
  const maintenant = MAINTENANT_DEMO.getUTCHours() * 60 + MAINTENANT_DEMO.getUTCMinutes();
  elements.push({ t: maintenant + 0.5, e: { type: "maintenant" } });
  return elements.sort((a, b) => a.t - b.t).map((x) => x.e);
}

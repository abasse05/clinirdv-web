"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { AppointmentActions } from "@/components/rdv/AppointmentActions";
import { AppointmentCard, AppointmentCell, FreeSlot, NextPatientCard, NowLine } from "@/components/rdv/AppointmentCard";
import { DayStrip } from "@/components/rdv/DayStrip";
import { SlotConflict, SlotPicker } from "@/components/rdv/SlotPicker";
import { AuditDiff, AuditRow } from "@/components/audit/AuditDiff";
import { Zigzag } from "@/components/brand/Motif";
import { Avatar } from "@/components/ui/Avatar";
import { Chip, Segmented } from "@/components/ui/Segmented";
import { Stepper } from "@/components/ui/Stepper";
import { useToast } from "@/components/ui/Toast";
import { AUDIT_DEMO, MAINTENANT_DEMO, MEDECINS, RDV_DU_JOUR, SESSIONS, creneauxDemo } from "@/lib/demo";
import { formatDateLongue, formatHeure, nomMedecin } from "@/lib/format";
import { MOTIF_ANNULATION_LIBELLES, type RendezVous } from "@/lib/types";

type RoleDemo = keyof typeof SESSIONS;

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-panneau bg-fond p-5 shadow-[inset_0_0_0_1px_var(--filet)] sm:p-7">
      <div>
        <h2 id={id} className="font-titre text-2xl font-extrabold tracking-tight">
          {title}
        </h2>
        {description && <p className="mt-1 text-sm text-texte-2">{description}</p>}
      </div>
      {children}
    </section>
  );
}

const JOURS = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"];
const COMPTES = [12, 9, 11, 8, 10, 4];
const ETAPES = ["Patient", "Médecin", "Date et créneau", "Motif", "Confirmation"];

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
  const prochain = useMemo(() => rdvs.find((r) => r.statut === "Planifie" && new Date(r.debut) > MAINTENANT_DEMO), [rdvs]);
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

  const avantMidi = rdvs.filter((r) => new Date(r.debut).getUTCHours() < 12);
  const apresMidi = rdvs.filter((r) => new Date(r.debut).getUTCHours() >= 12);
  /** Premier RDV après « maintenant » : la ligne « Maintenant » se place juste avant. */
  const apresMaintenant = rdvs.find((r) => new Date(r.debut) > MAINTENANT_DEMO)?.id;

  return (
    <AppShell session={SESSIONS[role]} pathname="/" onLogout={() => show({ message: "Déconnexion (démonstration)." })}>
      <main className="mx-auto flex min-w-0 max-w-6xl flex-col gap-6 px-4 py-7 sm:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-texte-2">
              <Link href="/kit" className="text-action underline-offset-2 hover:underline">
                Kit de base
              </Link>{" "}
              › Composants métier
            </p>
            <h1 className="mt-1 font-titre text-4xl font-extrabold tracking-tight">Composants métier</h1>
            <p className="mt-1 text-sm text-texte-2">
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
        <p className="-mt-3 text-sm text-texte-2">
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
              <div className="flex items-center justify-center gap-3 py-1 text-xs font-semibold text-texte-2">
                <Zigzag /> Pause · 12h00 – 14h00 <Zigzag />
              </div>
              {apresMidi.map((r) => (
                <AppointmentCard key={r.id} rdv={r} selected={r.id === selection} onSelect={(x) => setSelection(x.id)} />
              ))}
            </div>
            <div className="flex flex-col gap-3 rounded-panneau bg-surface p-5 shadow-[inset_0_0_0_1px_var(--filet)]">
              <p className="text-xs font-bold uppercase tracking-wider text-texte-2">Rendez-vous sélectionné</p>
              <p className="font-titre text-3xl font-extrabold">{formatHeure(rdvSel.debut)}</p>
              <p className="flex items-center gap-3">
                <Avatar nom={`${rdvSel.patient.nom} ${rdvSel.patient.prenoms}`} />
                <span>
                  <span className="block font-bold">
                    {rdvSel.patient.nom} {rdvSel.patient.prenoms}
                  </span>
                  <span className="block text-sm text-texte-2">
                    {nomMedecin(rdvSel.medecin)} · {rdvSel.motif}
                  </span>
                </span>
              </p>
              {rdvSel.motifAnnulation && (
                <p className="rounded-2xl bg-annule-bg px-3 py-2 text-sm text-annule-fg">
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

        {prochain && (
          <Section id="prochain" title="Prochain patient (médecin)">
            <NextPatientCard
              rdv={prochain}
              maintenant={MAINTENANT_DEMO}
              actions={
                <AppointmentActions
                  rdv={prochain}
                  disposition="ligne"
                  onHonorer={() => changerStatut(prochain.id, "Honore")}
                  onAbsent={() => changerStatut(prochain.id, "Absent")}
                  onReprogrammer={() => undefined}
                  onAnnuler={(d) => changerStatut(prochain.id, "Annule", { motifAnnulation: d.motif })}
                />
              }
            />
          </Section>
        )}

        <Section id="semaine" title="Cellules de la vue semaine">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {rdvs.slice(0, 4).map((r) => (
              <AppointmentCell key={r.id} rdv={r} selected={r.id === selection} onSelect={(x) => setSelection(x.id)} />
            ))}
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
            <button type="button" className="h-10 rounded-xl px-3 text-sm font-bold text-action hover:bg-lin" onClick={() => setEtape((e) => Math.max(0, e - 1))}>
              ← Étape précédente
            </button>
            <button type="button" className="h-10 rounded-xl px-3 text-sm font-bold text-action hover:bg-lin" onClick={() => setEtape((e) => Math.min(ETAPES.length - 1, e + 1))}>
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

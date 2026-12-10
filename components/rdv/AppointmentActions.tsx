"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { formatDateLongue, formatHeure, nomPatient } from "@/lib/format";
import { refusAnnulation, refusStatut } from "@/lib/regles-rdv";
import {
  COMMENTAIRE_ANNULATION_MAX,
  MOTIFS_ANNULATION,
  MOTIF_ANNULATION_LIBELLES,
  type AnnulerRendezVous,
  type MotifAnnulation,
  type RendezVous,
} from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Textarea } from "@/components/ui/Input";
import { Icon } from "@/components/icons/Icon";

type AppointmentActionsProps = {
  rdv: RendezVous;
  onHonorer: () => void;
  onAbsent: () => void;
  /** Absent : pas de bouton « Reprogrammer » (le médecin ne prend pas de RDV, il passe par le secrétariat). */
  onReprogrammer?: () => void;
  /** Renvoyer `false` (échec) garde la fenêtre d'annulation ouverte, avec la saisie. */
  onAnnuler: (demande: AnnulerRendezVous) => void | boolean | Promise<void | boolean>;
  /**
   * « Maintenant » (horloge de l'application) : désactive les actions que les règles refusent
   * (lib/regles-rdv.ts) et explique pourquoi. Sans lui, toutes les actions restent actives (vitrine).
   */
  maintenant?: Date;
  /** Action en cours (désactive les boutons et affiche un indicateur). */
  enCours?: "honorer" | "absent" | "annuler" | null;
  /** "pile" : boutons empilés pleine largeur (mobile) ; "ligne" : en ligne (ordinateur). */
  disposition?: "pile" | "ligne";
  className?: string;
};

/**
 * Actions de statut d'un rendez-vous planifié.
 * L'annulation ouvre une fenêtre qui impose un motif.
 * "Reprogrammer" n'apparaît que si `onReprogrammer` est fourni (masqué pour le médecin).
 */
export function AppointmentActions({
  rdv,
  onHonorer,
  onAbsent,
  onReprogrammer,
  onAnnuler,
  enCours = null,
  disposition = "pile",
  maintenant,
  className,
}: AppointmentActionsProps) {
  const [annulation, setAnnulation] = useState(false);

  if (rdv.statut !== "Planifie") {
    return (
      <p className={cn("rounded-2xl bg-lin px-4 py-3 text-corps text-texte-3", className)}>
        {onReprogrammer
          ? "Ce rendez-vous est clos. Pour le modifier, reprogrammez-en un nouveau."
          : "Ce rendez-vous est clos : son statut ne peut plus être changé."}
      </p>
    );
  }

  const occupe = enCours !== null;
  const pile = disposition === "pile";
  const refus = maintenant
    ? { honorer: refusStatut(rdv, "Honore", maintenant), absent: refusStatut(rdv, "Absent", maintenant), annuler: refusAnnulation(rdv, maintenant) }
    : { honorer: null, absent: null, annuler: null };
  const aide = [
    refus.honorer === "pas-commence" && `« Marquer honoré » et « Absent » seront possibles à ${formatHeure(rdv.debut)}, ou dès l’arrivée du patient.`,
    refus.honorer !== "pas-commence" && refus.absent === "pas-commence" && `« Absent » sera possible à ${formatHeure(rdv.debut)}.`,
    refus.absent === "patient-arrive" && "Le patient est en salle d’attente : pour le déclarer absent ou annuler, annulez d’abord son arrivée.",
    refus.annuler === "rdv-termine" && "Ce rendez-vous est passé : il ne peut plus être annulé.",
  ].filter(Boolean);

  return (
    <div className={cn(pile ? "flex flex-col gap-2" : "flex flex-wrap gap-2", className)}>
      <Button
        variant="structure"
        size={pile ? "lg" : "md"}
        fullWidth={pile}
        icon={<Icon name="check" strokeWidth={2.6} />}
        loading={enCours === "honorer"}
        disabled={occupe || refus.honorer !== null}
        onClick={onHonorer}
      >
        Marquer honoré
      </Button>
      <div className={cn(pile ? (onReprogrammer ? "grid grid-cols-2 gap-2" : "grid grid-cols-1") : "contents")}>
        <Button
          variant="secondaire"
          size={pile ? "lg" : "md"}
          icon={<Icon name="slash" />}
          loading={enCours === "absent"}
          disabled={occupe || refus.absent !== null}
          onClick={onAbsent}
        >
          Absent
        </Button>
        {onReprogrammer && (
          <Button variant="secondaire" size={pile ? "lg" : "md"} icon={<Icon name="calendar" />} disabled={occupe} onClick={onReprogrammer}>
            Reprogrammer
          </Button>
        )}
      </div>
      <Button
        variant="danger-contour"
        size={pile ? "lg" : "md"}
        fullWidth={pile}
        icon={<Icon name="close" strokeWidth={2.4} />}
        disabled={occupe || refus.annuler !== null}
        onClick={() => setAnnulation(true)}
      >
        {pile ? "Annuler le rendez-vous…" : "Annuler…"}
      </Button>

      <CancelDialog
        rdv={rdv}
        open={annulation}
        enCours={enCours === "annuler"}
        onClose={() => setAnnulation(false)}
        onConfirm={async (demande) => {
          if ((await onAnnuler(demande)) !== false) setAnnulation(false);
        }}
      />
      {aide.length > 0 && (
        <p className={cn("text-detail text-texte-2", !pile && "basis-full")}>{aide.join(" ")}</p>
      )}
    </div>
  );
}

type CancelDialogProps = {
  rdv: RendezVous;
  open: boolean;
  enCours?: boolean;
  onClose: () => void;
  onConfirm: (demande: AnnulerRendezVous) => void | Promise<void>;
};

/** Annulation avec motif obligatoire, commentaire facultatif et SMS au patient. */
export function CancelDialog({ rdv, open, enCours, onClose, onConfirm }: CancelDialogProps) {
  const [motif, setMotif] = useState<MotifAnnulation | null>(null);
  const [commentaire, setCommentaire] = useState("");
  const [prevenir, setPrevenir] = useState(true);
  const [tente, setTente] = useState(false);

  const erreurMotif = tente && !motif ? "Choisissez un motif d’annulation." : undefined;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Annuler le rendez-vous"
      description={`${nomPatient(rdv.patient)} · ${formatDateLongue(rdv.debut)} à ${formatHeure(rdv.debut)}. Le motif est obligatoire et sera inscrit au journal.`}
      footer={
        <>
          <Button variant="secondaire" onClick={onClose} disabled={enCours}>
            Retour
          </Button>
          <Button
            variant="danger"
            loading={enCours}
            loadingLabel="Annulation…"
            onClick={() => {
              setTente(true);
              if (!motif) return;
              void onConfirm({ motif, commentaire: commentaire.trim() || null, prevenirPatient: prevenir });
            }}
          >
            Confirmer l’annulation
          </Button>
        </>
      }
    >
      <fieldset className="flex flex-col gap-1.5" aria-describedby={erreurMotif ? "motif-erreur" : undefined}>
        <legend className="mb-1.5 text-corps font-semibold">Motif</legend>
        {MOTIFS_ANNULATION.map((m) => {
          const checked = motif === m;
          return (
            <label
              key={m}
              className={cn(
                "flex min-h-[50px] cursor-pointer items-center gap-3 rounded-2xl px-3.5 font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-action",
                checked ? "border-2 border-action bg-accent-pale" : "border-[1.5px] border-filet bg-fond",
              )}
            >
              <input type="radio" name="motif-annulation" checked={checked} onChange={() => setMotif(m)} className="size-5 accent-[var(--action)]" />
              {MOTIF_ANNULATION_LIBELLES[m]}
            </label>
          );
        })}
        {erreurMotif && (
          <p id="motif-erreur" className="flex items-center gap-1.5 text-detail text-danger">
            <Icon name="alert" size={16} /> {erreurMotif}
          </p>
        )}
      </fieldset>
      <Field label="Commentaire" optional>
        <Textarea rows={2} value={commentaire} onChange={(e) => setCommentaire(e.target.value)} maxLength={COMMENTAIRE_ANNULATION_MAX} />
      </Field>
      <label className="flex items-center gap-2.5 text-corps font-semibold">
        <input type="checkbox" checked={prevenir} onChange={(e) => setPrevenir(e.target.checked)} className="size-5 accent-[var(--structure)]" />
        Prévenir le patient par SMS
      </label>
    </Dialog>
  );
}

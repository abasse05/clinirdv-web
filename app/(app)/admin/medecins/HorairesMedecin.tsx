"use client";

import { useState } from "react";
import { Icon } from "@/components/icons/Icon";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Input";
import { Notice } from "@/components/ui/States";
import { Switch } from "@/components/ui/Switch";
import { cn } from "@/lib/cn";
import { formatCompte, formatHeureHoraire } from "@/lib/format";
import {
  DEBUT_APRES_MIDI,
  HEURES_PROPOSEES,
  JOURS_SEMAINE,
  JOUR_LIBELLES,
  compterCreneaux,
  demiJournees,
  formatPlagesJour,
  plagesDuJour,
  remplacerJour,
  validerHoraires,
  type ErreursHoraires,
} from "@/lib/medecins";
import type { JourSemaine, PlageHoraire } from "@/lib/types";

/*
 * Horaires de consultation d'une fiche médecin (G-Bureau-Medecins, G-Mobile 02) :
 * - "grille" (panneau, ordinateur) : Matin / Après-midi × lundi…samedi, une case par demi-journée ;
 * - "liste" (plein écran, mobile) : une ligne par jour.
 * Une case ou une ligne ouvre la journée dans un `Dialog` : matin et après-midi activables, heures de début et
 * de fin (quart d'heure), contrôlées par `validerHoraires` (lib/medecins.ts) avant de revenir à la fiche.
 */

type DemiJournee = { actif: boolean; debut: string; fin: string };

const MATIN_DEFAUT = { debut: "08:00", fin: "12:00" };
const APRES_MIDI_DEFAUT = { debut: "14:00", fin: "17:00" };

/** Heures proposées, plus l'heure actuelle si elle n'est pas sur le quart d'heure (08h05 reste choisie). */
function options(courante: string): string[] {
  return HEURES_PROPOSEES.includes(courante) ? [...HEURES_PROPOSEES] : [...HEURES_PROPOSEES, courante].sort();
}

/** « 9 demi-journées, 63 créneaux par semaine » (accords compris). */
export function resumeSemaine(horaires: readonly PlageHoraire[], dureeCreneau: number): string {
  const { demiJournees: d, creneaux } = compterCreneaux(horaires, dureeCreneau);
  return `${formatCompte(d, "demi-journée", "demi-journées")}, ${formatCompte(creneaux, "créneau", "créneaux")} par semaine`;
}

export function HorairesMedecin({
  horaires,
  dureeCreneau,
  onChange,
  disposition,
  erreur,
  erreursJours = {},
  desactive = false,
}: {
  horaires: PlageHoraire[];
  dureeCreneau: number;
  onChange: (horaires: PlageHoraire[]) => void;
  disposition: "grille" | "liste";
  erreur?: string;
  erreursJours?: ErreursHoraires;
  desactive?: boolean;
}) {
  const [jourOuvert, setJourOuvert] = useState<JourSemaine | null>(null);

  return (
    <div className="flex flex-col gap-2">
      {disposition === "grille" ? (
        <Grille horaires={horaires} erreursJours={erreursJours} desactive={desactive} onOuvrir={setJourOuvert} />
      ) : (
        <Liste horaires={horaires} erreursJours={erreursJours} desactive={desactive} onOuvrir={setJourOuvert} />
      )}
      <p className="text-detail text-texte-2">
        {disposition === "grille" ? "Cliquez sur une case pour l’activer ou modifier ses heures. " : "Touchez un jour pour modifier ses heures. "}
        {resumeSemaine(horaires, dureeCreneau)}.
      </p>
      {erreur && (
        <p className="flex items-start gap-1.5 text-detail text-danger">
          <Icon name="alert" size={16} strokeWidth={2.2} className="mt-px shrink-0" />
          {erreur}
        </p>
      )}
      {jourOuvert && (
        <DialogJour
          key={jourOuvert}
          jour={jourOuvert}
          horaires={horaires}
          dureeCreneau={dureeCreneau}
          onClose={() => setJourOuvert(null)}
          onValider={(plages) => {
            onChange(remplacerJour(horaires, jourOuvert, plages));
            setJourOuvert(null);
          }}
        />
      )}
    </div>
  );
}

function Grille({
  horaires,
  erreursJours,
  desactive,
  onOuvrir,
}: {
  horaires: PlageHoraire[];
  erreursJours: ErreursHoraires;
  desactive: boolean;
  onOuvrir: (jour: JourSemaine) => void;
}) {
  const lignes = [
    { cle: "matin", libelle: "Matin" },
    { cle: "apresMidi", libelle: "Après-midi" },
  ] as const;
  return (
    <div role="group" aria-label="Horaires de la semaine" className="grid grid-cols-[minmax(0,64px)_repeat(6,minmax(0,1fr))] gap-1.5 text-detail">
      <span aria-hidden="true" />
      {JOURS_SEMAINE.map((j) => (
        <span key={j} aria-hidden="true" className={cn("text-center font-bold", erreursJours[j] && "text-danger")}>
          {JOUR_LIBELLES[j].court}
        </span>
      ))}
      {lignes.map((ligne) => (
        <div key={ligne.cle} className="contents">
          <span aria-hidden="true" className="self-center font-semibold text-texte-2">
            {ligne.libelle}
          </span>
          {JOURS_SEMAINE.map((j) => {
            const demi = demiJournees(horaires, j);
            const plage = demi[ligne.cle];
            // Journée continue (une plage du matin qui déborde sur l'après-midi) : la case de l'après-midi le dit.
            const continue_ = ligne.cle === "apresMidi" && !plage && demi.matin && demi.matin.fin > DEBUT_APRES_MIDI;
            const texte = plage ? formatPlagesJour([plage]) : continue_ ? "continu" : "—";
            const etat = plage ? `de ${formatPlagesJour([plage])}` : continue_ ? "journée continue" : "pas de consultation";
            return (
              <button
                key={j}
                type="button"
                disabled={desactive}
                aria-pressed={!!plage || !!continue_}
                aria-label={`${JOUR_LIBELLES[j].long}, ${ligne.libelle.toLowerCase()} : ${etat}. Modifier la journée`}
                onClick={() => onOuvrir(j)}
                className={cn(
                  "flex min-h-[54px] items-center justify-center rounded-champ px-0.5 text-center text-mini font-bold leading-tight transition-colors disabled:opacity-60",
                  plage || continue_ ? "bg-succes-pale text-structure hover:brightness-95" : "border-2 border-dotted border-filet bg-fond text-texte-2 hover:bg-surface",
                  erreursJours[j] && "ring-2 ring-danger",
                )}
              >
                {texte}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function Liste({
  horaires,
  erreursJours,
  desactive,
  onOuvrir,
}: {
  horaires: PlageHoraire[];
  erreursJours: ErreursHoraires;
  desactive: boolean;
  onOuvrir: (jour: JourSemaine) => void;
}) {
  return (
    <ul className="flex flex-col overflow-hidden rounded-carte bg-surface shadow-[inset_0_0_0_1px_var(--filet)]">
      {JOURS_SEMAINE.map((j, i) => {
        const plages = plagesDuJour(horaires, j);
        return (
          <li key={j} className={cn(i > 0 && "border-t border-filet")}>
            <button
              type="button"
              disabled={desactive}
              onClick={() => onOuvrir(j)}
              aria-label={`${JOUR_LIBELLES[j].long} : ${plages.length ? formatPlagesJour(plages) : "pas de consultation"}. Modifier`}
              className={cn("flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-lin/50 disabled:opacity-60", erreursJours[j] && "bg-danger-pale")}
            >
              <span className="w-10 shrink-0 font-bold">{JOUR_LIBELLES[j].abrege}</span>
              <span className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                {plages.length ? (
                  plages.map((p) => (
                    <span key={p.debut} className="whitespace-nowrap rounded-full bg-succes-pale px-2.5 py-1 text-detail font-bold text-structure">
                      {formatPlagesJour([p])}
                    </span>
                  ))
                ) : (
                  <span className="text-detail text-texte-2">Pas de consultation</span>
                )}
              </span>
              <Icon name="chevronRight" size={18} className="shrink-0 text-texte-3" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Édition d'une journée : matin et après-midi, chacun activable avec ses heures. */
function DialogJour({
  jour,
  horaires,
  dureeCreneau,
  onClose,
  onValider,
}: {
  jour: JourSemaine;
  horaires: PlageHoraire[];
  dureeCreneau: number;
  onClose: () => void;
  onValider: (plages: Omit<PlageHoraire, "jour">[]) => void;
}) {
  const initial = demiJournees(horaires, jour);
  const [matin, setMatin] = useState<DemiJournee>(initial.matin ? { actif: true, ...initial.matin } : { actif: false, ...MATIN_DEFAUT });
  const [apresMidi, setApresMidi] = useState<DemiJournee>(initial.apresMidi ? { actif: true, ...initial.apresMidi } : { actif: false, ...APRES_MIDI_DEFAUT });
  const [erreur, setErreur] = useState<string | null>(null);

  function valider() {
    const plages = [matin, apresMidi].filter((d) => d.actif).map(({ debut, fin }) => ({ debut, fin }));
    const controle = validerHoraires(plages.map((p) => ({ jour, ...p })), dureeCreneau);
    if (!controle.ok) {
      // Message sans le nom du jour, déjà dans le titre.
      setErreur(controle.erreur.replace(`${JOUR_LIBELLES[jour].long} : `, "").replace(/^./, (c) => c.toUpperCase()));
      return;
    }
    onValider(plages);
  }

  const demi = (libelle: string, valeur: DemiJournee, changer: (d: DemiJournee) => void) => (
    <div className="flex flex-col gap-2">
      <Switch
        checked={valeur.actif}
        onCheckedChange={(actif) => {
          changer({ ...valeur, actif });
          setErreur(null);
        }}
        label={libelle}
        description={valeur.actif ? `De ${formatHeureHoraire(valeur.debut)} à ${formatHeureHoraire(valeur.fin)}` : "Pas de consultation"}
      />
      {valeur.actif && (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Début">
            <Select
              value={valeur.debut}
              onChange={(e) => {
                changer({ ...valeur, debut: e.target.value });
                setErreur(null);
              }}
            >
              {options(valeur.debut).map((h) => (
                <option key={h} value={h}>
                  {formatHeureHoraire(h)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Fin">
            <Select
              value={valeur.fin}
              onChange={(e) => {
                changer({ ...valeur, fin: e.target.value });
                setErreur(null);
              }}
            >
              {options(valeur.fin).map((h) => (
                <option key={h} value={h}>
                  {formatHeureHoraire(h)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}
    </div>
  );

  return (
    <Dialog
      open
      onClose={onClose}
      title={JOUR_LIBELLES[jour].long}
      description={`Créneaux de ${dureeCreneau} min. L’écart entre le matin et l’après-midi est la pause.`}
      footer={
        <>
          <Button variant="secondaire" onClick={onClose}>
            Annuler
          </Button>
          <Button onClick={valider}>Valider</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {demi("Matin", matin, setMatin)}
        {demi("Après-midi", apresMidi, setApresMidi)}
        <div aria-live="assertive">{erreur && <Notice ton="erreur">{erreur}</Notice>}</div>
      </div>
    </Dialog>
  );
}

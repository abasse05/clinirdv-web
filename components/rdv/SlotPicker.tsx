"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";
import { formatHeure, formatJour } from "@/lib/format";
import type { Creneau } from "@/lib/types";
import { Icon } from "@/components/icons/Icon";

type SlotPickerProps = {
  creneaux: Creneau[];
  /** Instant ISO du créneau choisi. */
  value: string | null;
  onValueChange: (debut: string) => void;
  /** Masque les créneaux déjà passés (aujourd'hui). */
  maintenant?: Date;
  className?: string;
};

/**
 * Choix d'un créneau : libres sélectionnables, pris barrés et désactivés,
 * regroupés en matin / après-midi. Groupe de boutons radio accessible.
 */
export function SlotPicker({ creneaux, value, onValueChange, maintenant, className }: SlotPickerProps) {
  const id = useId();
  const visibles = maintenant ? creneaux.filter((c) => new Date(c.debut) > maintenant) : creneaux;
  const groupes = [
    { titre: "Matin", items: visibles.filter((c) => new Date(c.debut).getUTCHours() < 12) },
    { titre: "Après-midi", items: visibles.filter((c) => new Date(c.debut).getUTCHours() >= 12) },
  ].filter((g) => g.items.length > 0);

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {groupes.map((groupe) => {
        const libres = groupe.items.filter((c) => c.disponible).length;
        return (
          <div key={groupe.titre} role="radiogroup" aria-labelledby={`${id}-${groupe.titre}`} className="flex flex-col gap-2">
            <p id={`${id}-${groupe.titre}`} className="text-detail font-bold text-texte-2">
              {groupe.titre} · {libres} libre{libres > 1 ? "s" : ""}
            </p>
            <div className="grid grid-cols-4 gap-2">
              {groupe.items.map((c) => {
                const heure = formatHeure(c.debut);
                const checked = value === c.debut;
                if (!c.disponible) {
                  return (
                    <button
                      key={c.debut}
                      type="button"
                      role="radio"
                      aria-checked={false}
                      aria-disabled="true"
                      aria-label={`${heure}, déjà pris`}
                      tabIndex={-1}
                      className="h-12 cursor-not-allowed rounded-[14px] bg-lin/70 font-semibold text-texte-2/70 line-through"
                    >
                      {heure}
                    </button>
                  );
                }
                return (
                  <button
                    key={c.debut}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    onClick={() => onValueChange(c.debut)}
                    className={cn(
                      "flex h-12 items-center justify-center gap-1 rounded-[14px] font-bold transition-colors",
                      checked ? "bg-structure text-sur-structure" : "border-[1.5px] border-filet bg-fond text-encre hover:border-action",
                    )}
                  >
                    {checked && <Icon name="check" size={14} strokeWidth={3} />}
                    {heure}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      <div className="flex flex-wrap gap-4 text-detail text-texte-2" aria-hidden="true">
        <span className="flex items-center gap-1.5"><span className="size-3.5 rounded-[5px] border-[1.5px] border-filet" />Libre</span>
        <span className="flex items-center gap-1.5"><span className="size-3.5 rounded-[5px] bg-lin" /><s>Pris</s></span>
        <span className="flex items-center gap-1.5"><span className="size-3.5 rounded-[5px] bg-structure" />Choisi</span>
      </div>
    </div>
  );
}

/** Alternatives proposées quand l'API répond 409 (créneau pris entre-temps). */
export function SlotConflict({
  demande,
  proposes,
  onChoisir,
  className,
}: {
  demande: string;
  proposes: Creneau[];
  onChoisir: (debut: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div role="alert" className="flex flex-col gap-2 rounded-[24px] bg-danger-pale p-4 text-danger-texte">
        <p className="flex items-center gap-2.5 font-titre text-titre-section font-extrabold">
          <span className="flex size-10 items-center justify-center rounded-[14px] bg-danger text-sur-action">
            <Icon name="clock" size={20} />
          </span>
          Ce créneau vient d’être pris
        </p>
        <p className="text-corps leading-relaxed">
          {demande} a été réservé par un autre poste il y a quelques secondes. Le reste de votre saisie est conservé.
        </p>
      </div>
      <p className="font-bold">Créneaux libres les plus proches</p>
      <div className="grid grid-cols-2 gap-2">
        {proposes.map((c) => {
          const jour = formatJour(c.debut);
          return (
            <button
              key={c.debut}
              type="button"
              onClick={() => onChoisir(c.debut)}
              className="flex h-14 flex-col items-center justify-center rounded-2xl border-[1.5px] border-structure bg-fond leading-tight text-structure hover:bg-surface"
            >
              <span className="text-detail font-semibold">
                {jour.court} {jour.numero}
              </span>
              <span className="font-titre text-corps font-extrabold">{formatHeure(c.debut)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

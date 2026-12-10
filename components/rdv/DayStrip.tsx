"use client";

import { useRef } from "react";
import { cn } from "@/lib/cn";
import { formatDateLongue, formatJour } from "@/lib/format";

type Day = { date: string; /** Nombre de RDV, affiché sous le numéro. */ count?: number; disabled?: boolean };

type DayStripProps = {
  days: Day[];
  value: string;
  onValueChange: (date: string) => void;
  className?: string;
};

/**
 * Barre de jours. Les flèches du clavier changent de jour ; sur mobile,
 * un balayage horizontal sur la liste (géré par la page) appelle aussi onValueChange.
 */
export function DayStrip({ days, value, onValueChange, className }: DayStripProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const index = days.findIndex((d) => d.date === value);

  function move(delta: number) {
    let i = index;
    do {
      i += delta;
    } while (days[i]?.disabled);
    const next = days[i];
    if (next) {
      onValueChange(next.date);
      listRef.current?.querySelector<HTMLButtonElement>(`[data-date="${next.date}"]`)?.focus();
    }
  }

  return (
    <div
      ref={listRef}
      role="radiogroup"
      aria-label="Jour affiché"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          move(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          move(-1);
        }
      }}
      className={cn("-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]", className)}
    >
      {days.map((day) => {
        const active = day.date === value;
        const j = formatJour(day.date);
        return (
          <button
            key={day.date}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`${formatDateLongue(day.date)}${day.count !== undefined ? `, ${day.count} rendez-vous` : ""}`}
            data-date={day.date}
            tabIndex={active ? 0 : -1}
            disabled={day.disabled}
            onClick={() => onValueChange(day.date)}
            className={cn(
              "flex h-[70px] w-[54px] shrink-0 flex-col items-center justify-center rounded-[20px] transition-colors disabled:opacity-40",
              active ? "bg-action text-sur-action" : "bg-lin text-encre hover:bg-filet",
            )}
          >
            <span className="text-mini font-semibold">{j.court}</span>
            <span className="font-titre text-titre-section font-extrabold leading-none">{j.numero}</span>
            {day.count !== undefined && <span className="text-mini font-medium">{day.count} RDV</span>}
          </button>
        );
      })}
    </div>
  );
}

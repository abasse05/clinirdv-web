import { cn } from "@/lib/cn";
import { Icon } from "@/components/icons/Icon";

export type Step = { label: string; /** Résumé du choix fait, ex. "Konan Affoué". */ value?: string };

type StepperProps = {
  steps: Step[];
  /** Index de l'étape en cours (0 = première). */
  current: number;
  className?: string;
};

/**
 * Étapes du parcours guidé.
 * Mobile : barre segmentée + « Étape x sur n ». Ordinateur : liste détaillée.
 */
export function Stepper({ steps, current, className }: StepperProps) {
  return (
    <div className={className}>
      {/* Mobile */}
      <div className="flex flex-col gap-2 sm:hidden">
        <p className="text-detail font-bold text-texte-2">
          Étape {current + 1} sur {steps.length} · {steps[current]?.label}
        </p>
        <div
          role="progressbar"
          aria-label="Progression"
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={current + 1}
          className="flex gap-1"
        >
          {steps.map((s, i) => (
            <span key={s.label} className={cn("h-1.5 flex-1 rounded-full", i <= current ? "bg-action" : "bg-lin")} />
          ))}
        </div>
      </div>

      {/* Ordinateur */}
      <ol className="hidden flex-wrap gap-3 rounded-[22px] bg-surface px-4 py-3.5 shadow-[inset_0_0_0_1px_var(--filet)] sm:flex">
        {steps.map((s, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <li key={s.label} aria-current={active ? "step" : undefined} className="flex min-w-[150px] flex-1 items-center gap-2.5">
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-xl font-extrabold",
                  done && "bg-structure text-sur-structure",
                  active && "bg-action text-sur-action",
                  !done && !active && "bg-lin text-texte-2",
                )}
              >
                {done ? <Icon name="check" size={16} strokeWidth={3} /> : i + 1}
                {done && <span className="sr-only">terminée</span>}
              </span>
              <span className="min-w-0">
                <span className={cn("block text-corps font-bold", !done && !active ? "text-texte-2" : "text-encre")}>{s.label}</span>
                {s.value && <span className="block break-words text-detail leading-tight text-texte-2">{s.value}</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

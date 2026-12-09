"use client";

import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type SwitchProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  className?: string;
};

/** Interrupteur on/off avec libellé, présenté comme une ligne de réglage. */
export function Switch({ checked, onCheckedChange, label, description, disabled, className }: SwitchProps) {
  const id = useId();
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-[18px] bg-surface px-3.5 py-3 shadow-[inset_0_0_0_1px_var(--filet)]",
        disabled && "opacity-60",
        className,
      )}
    >
      <div className="flex-1">
        <label htmlFor={id} className="block font-bold text-encre">
          {label}
        </label>
        {description && (
          <p id={`${id}-desc`} className="text-detail text-texte-2">
            {description}
          </p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? `${id}-desc` : undefined}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          "relative h-[30px] w-12 shrink-0 rounded-full transition-colors",
          checked ? "bg-structure" : "bg-filet",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-1 size-[22px] rounded-full bg-white shadow transition-[left]",
            checked ? "left-[22px]" : "left-1",
          )}
        />
      </button>
    </div>
  );
}

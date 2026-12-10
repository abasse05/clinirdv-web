"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/icons/Icon";

type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Boutons du bas (Retour / Confirmer…). */
  footer?: ReactNode;
  className?: string;
};

/**
 * Fenêtre modale basée sur <dialog> natif : piège du focus, touche Échap
 * et retour du focus fournis par le navigateur.
 * Sur mobile elle monte du bas (bottom sheet) ; sur ordinateur elle est centrée.
 */
export function Dialog({ open, onClose, title, description, children, footer, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Clic sur le voile (en dehors du contenu) : fermeture.
        if (e.target === e.currentTarget) onClose();
      }}
      className={cn(
        "m-0 mt-auto w-full max-w-none bg-transparent p-0 text-encre backdrop:bg-encre/45",
        "sm:m-auto sm:max-w-lg",
        className,
      )}
    >
      <div className="flex max-h-[88vh] flex-col gap-3 overflow-y-auto rounded-t-[32px] bg-fond px-5 pb-7 pt-3 sm:rounded-panneau sm:pt-6">
        <span aria-hidden="true" className="h-[5px] w-11 self-center rounded-full bg-filet sm:hidden" />
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <h2 id={titleId} className="font-titre text-titre-section font-extrabold leading-tight">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1 text-corps text-texte-2">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex size-11 shrink-0 items-center justify-center rounded-[14px] text-texte-2 hover:bg-lin"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        {children}
        {footer && <div className="mt-1 grid grid-cols-2 gap-2">{footer}</div>}
      </div>
    </dialog>
  );
}

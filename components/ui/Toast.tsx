"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/icons/Icon";

type ToastKind = "succes" | "erreur";

type ToastOptions = {
  kind?: ToastKind;
  message: ReactNode;
  /** Bouton d'action : « Annuler » sur un succès, « Réessayer » sur une erreur. */
  action?: { label: string; onAction: () => void };
  /** Durée en ms. Par défaut 6 s pour un succès ; une erreur reste affichée. */
  duration?: number;
};

type ToastItem = ToastOptions & { id: number; kind: ToastKind };

const ToastContext = createContext<{ show: (options: ToastOptions) => void } | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const show = useCallback((options: ToastOptions) => {
    const id = nextId.current++;
    setToasts((list) => [...list.slice(-2), { ...options, id, kind: options.kind ?? "succes" }]);
  }, []);

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-4 pb-[calc(var(--tabbar-encombrement)+6px)] sm:items-end lg:pb-6">
        {toasts.map((toast) => (
          <ToastView key={toast.id} toast={toast} onDismiss={() => dismiss(toast.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({ toast, onDismiss }: { toast: ToastItem; onDismiss: () => void }) {
  const duration = toast.duration ?? (toast.kind === "succes" ? 6000 : undefined);
  // Garder la dernière fonction sans relancer le minuteur à chaque rendu.
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);
  useEffect(() => {
    if (!duration) return;
    const timer = setTimeout(() => dismissRef.current(), duration);
    return () => clearTimeout(timer);
  }, [duration]);

  const success = toast.kind === "succes";
  return (
    <div
      role={success ? "status" : "alert"}
      className={cn(
        "pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-[20px] py-3 pl-4 pr-3 shadow-lg",
        success ? "bg-structure text-sur-structure" : "bg-danger-pale text-danger-texte",
      )}
    >
      <Icon name={success ? "check" : "alert"} size={20} strokeWidth={success ? 2.8 : 2.2} />
      <div className="flex-1 text-corps">{toast.message}</div>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action?.onAction();
            onDismiss();
          }}
          className={cn(
            "h-10 rounded-xl px-3 text-corps font-bold",
            success ? "bg-voile-fort text-accent-pale" : "bg-danger text-sur-action",
          )}
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Fermer le message"
        className="flex size-9 items-center justify-center rounded-xl opacity-80 hover:opacity-100"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast doit être utilisé dans <ToastProvider>.");
  return ctx;
}

"use client";

import { Avatar } from "@/components/ui/Avatar";
import { Chip } from "@/components/ui/Segmented";
import { cn } from "@/lib/cn";
import { initiales, nomMedecin } from "@/lib/format";
import type { Medecin } from "@/lib/types";

/**
 * Filtre par médecin (Secrétaire, Admin) : « Tous », puis un médecin actif par puce.
 * Mobile (C-Mobile 03) : initiales, nom complet pour les lecteurs d'écran ; ordinateur (C-Bureau-Agenda) :
 * pastille d'initiales et « Dr Bamba ».
 */
export function FiltreMedecins({
  medecins,
  valeur,
  onValueChange,
  disposition,
  className,
}: {
  medecins: Medecin[];
  valeur: string | null;
  onValueChange: (medecinId: string | null) => void;
  disposition: "court" | "long";
  className?: string;
}) {
  const court = disposition === "court";
  return (
    <div role="group" aria-label="Médecin affiché" className={cn("flex gap-2", court ? "-mx-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" : "flex-wrap", className)}>
      <Chip pressed={valeur === null} onClick={() => onValueChange(null)}>
        {court ? "Tous" : "Tous les médecins"}
      </Chip>
      {medecins.map((m) => {
        const nom = nomMedecin(m);
        return (
          <Chip key={m.id} pressed={valeur === m.id} onClick={() => onValueChange(m.id)}>
            {court ? (
              <>
                <span aria-hidden="true">{initiales(nom)}</span>
                <span className="sr-only">{nom}</span>
              </>
            ) : (
              <>
                <Avatar nom={`${m.nom} ${m.prenoms}`} size="sm" className="-ml-2.5" />
                <span aria-hidden="true">Dr {m.nom}</span>
                <span className="sr-only">{nom}</span>
              </>
            )}
          </Chip>
        );
      })}
    </div>
  );
}

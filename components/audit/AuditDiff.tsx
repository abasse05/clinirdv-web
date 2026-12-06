import { cn } from "@/lib/cn";
import { formatDateLongue, formatHeure } from "@/lib/format";
import { ROLE_LIBELLES, type AuditEntry, type TypeAudit } from "@/lib/types";
import { Icon, type IconName } from "@/components/icons/Icon";

export const TYPE_AUDIT_META: Record<TypeAudit, { label: string; icon: IconName; classes: string }> = {
  Connexion: { label: "Connexion", icon: "login", classes: "bg-absent-bg text-absent-fg" },
  ConnexionRefusee: { label: "Échec", icon: "warning", classes: "bg-annule-bg text-annule-fg" },
  Creation: { label: "Création", icon: "plus", classes: "bg-honore-bg text-honore-fg" },
  Modification: { label: "Modification", icon: "edit", classes: "bg-planifie-bg text-planifie-fg" },
  Annulation: { label: "Annulation", icon: "close", classes: "bg-annule-bg text-annule-fg" },
  Compte: { label: "Compte", icon: "key", classes: "bg-encre text-fond" },
  Conflit: { label: "Conflit", icon: "warning", classes: "bg-annule-bg text-annule-fg" },
};

export function AuditTypeIcon({ type, size = 34 }: { type: TypeAudit; size?: number }) {
  const meta = TYPE_AUDIT_META[type];
  return (
    <span
      aria-hidden="true"
      className={cn("flex shrink-0 items-center justify-center rounded-xl", meta.classes)}
      style={{ width: size, height: size }}
    >
      <Icon name={meta.icon} size={Math.round(size * 0.47)} strokeWidth={2.4} />
    </span>
  );
}

/** Ligne du journal (liste chronologique). */
export function AuditRow({ entry, selected, onSelect }: { entry: AuditEntry; selected?: boolean; onSelect?: (e: AuditEntry) => void }) {
  return (
    <button
      type="button"
      onClick={() => onSelect?.(entry)}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "flex w-full items-start gap-3 rounded-[18px] px-3 py-2.5 text-left",
        selected ? "bg-accent-pale shadow-[0_0_0_2px_var(--action)]" : "bg-surface shadow-[inset_0_0_0_1px_var(--filet)] hover:bg-lin/50",
      )}
    >
      <AuditTypeIcon type={entry.type} />
      <span className="min-w-0 flex-1">
        <span className="flex justify-between gap-2">
          <span className="font-bold">{entry.action}</span>
          <span className="font-titre text-sm font-bold">{formatHeure(entry.date)}</span>
        </span>
        <span className="block truncate text-[13px] text-texte-3">{entry.entite.libelle}</span>
        <span className="block text-xs text-texte-2">
          par {entry.utilisateur.nomComplet}
          {entry.utilisateur.role ? ` · ${ROLE_LIBELLES[entry.utilisateur.role]}` : ""}
        </span>
      </span>
    </button>
  );
}

/**
 * Détail d'une entrée : informations sur l'action et tableau Champ / Avant / Après.
 * Le journal est en lecture seule.
 */
export function AuditDiff({ entry, className }: { entry: AuditEntry; className?: string }) {
  const meta = [
    ["Utilisateur", `${entry.utilisateur.nomComplet}${entry.utilisateur.role ? ` · ${ROLE_LIBELLES[entry.utilisateur.role]}` : ""}`],
    ["Date", `${formatDateLongue(entry.date)} à ${formatHeure(entry.date)}`],
    ["Élément", entry.entite.libelle],
    ["Poste", [entry.poste, entry.adresseIp].filter(Boolean).join(" · ") || "—"],
    ["Référence", entry.reference],
  ];
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="flex items-center gap-3">
        <AuditTypeIcon type={entry.type} size={48} />
        <div>
          <h2 className="font-titre text-[22px] font-extrabold leading-tight">{entry.action}</h2>
          <p className="text-sm text-texte-2">{TYPE_AUDIT_META[entry.type].label}</p>
        </div>
      </div>
      <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-2 text-sm">
        {meta.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-texte-2">{k}</dt>
            <dd className="m-0">{v}</dd>
          </div>
        ))}
      </dl>

      {entry.changements && entry.changements.length > 0 && (
        <div className="overflow-hidden rounded-[18px] shadow-[inset_0_0_0_1px_var(--filet)]">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">
              {entry.changements.length} champ(s) modifié(s), valeurs avant et après
            </caption>
            <thead>
              <tr className="bg-lin text-left text-xs font-extrabold tracking-wider">
                <th scope="col" className="px-3 py-2.5">CHAMP</th>
                <th scope="col" className="px-3 py-2.5 text-annule-fg">AVANT</th>
                <th scope="col" className="px-3 py-2.5 text-honore-fg">APRÈS</th>
              </tr>
            </thead>
            <tbody>
              {entry.changements.map((c) => (
                <tr key={c.champ} className="border-t border-lin align-top">
                  <th scope="row" className="px-3 py-3 text-left font-bold">{c.libelle}</th>
                  <td className="bg-annule-bg/50 px-3 py-3">
                    {c.avant ? <del className="text-danger-texte">{c.avant}</del> : <span className="text-texte-2">(vide)</span>}
                  </td>
                  <td className="bg-honore-bg/50 px-3 py-3">
                    {c.apres ? <ins className="font-bold text-honore-fg no-underline">{c.apres}</ins> : <span className="text-texte-2">(vide)</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {entry.champsInchanges && entry.champsInchanges.length > 0 && (
        <details className="group">
          <summary className="flex min-h-9 cursor-pointer items-center gap-1 text-sm font-bold text-action">
            <Icon name="chevronRight" size={16} className="transition-transform group-open:rotate-90" />
            Champs inchangés ({entry.champsInchanges.length})
          </summary>
          <dl className="mt-1.5 grid grid-cols-[130px_1fr] overflow-hidden rounded-[14px] text-sm text-texte-2 shadow-[inset_0_0_0_1px_var(--filet)]">
            {entry.champsInchanges.map((c) => (
              <div key={c.libelle} className="contents">
                <dt className="border-t border-lin px-3 py-2 first:border-t-0">{c.libelle}</dt>
                <dd className="m-0 border-t border-lin px-3 py-2">{c.valeur ?? "—"}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}

      <p className="text-[13px] leading-relaxed text-texte-2">
        Le journal est en lecture seule : aucune entrée ne peut être modifiée ni supprimée, même par un administrateur.
      </p>
    </div>
  );
}

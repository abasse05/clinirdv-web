import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatDateLongue, formatHeure } from "@/lib/format";
import { estTelephoneAffiche } from "@/lib/phone";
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

export type AuditRowDisposition = "carte" | "colonnes" | "compacte";

const auteur = (entry: AuditEntry) => entry.utilisateur.nomComplet;
const roleDe = (entry: AuditEntry) => (entry.utilisateur.role ? ROLE_LIBELLES[entry.utilisateur.role] : null);

/**
 * Ligne du journal (liste chronologique).
 * - `disposition` :
 *   - "carte" (défaut) : pastille, action et heure, élément, auteur ; liste du journal (J-*) ;
 *   - "colonnes" : grille heure | pastille | auteur et rôle | action | élément, filet en haut (AD-Bureau,
 *     « Dernières actions du journal ») ; prévoir un conteneur `overflow-x-auto` avec une largeur minimale ;
 *   - "compacte" : heure, « Auteur · action » et l'élément dessous (M-Mobile 05).
 * - `href` : la ligne est un lien (ex. `/admin/journal?entree=<id>`) ; sinon un bouton qui appelle `onSelect`.
 */
export function AuditRow({
  entry,
  selected,
  onSelect,
  href,
  disposition = "carte",
}: {
  entry: AuditEntry;
  selected?: boolean;
  onSelect?: (e: AuditEntry) => void;
  href?: string;
  disposition?: AuditRowDisposition;
}) {
  const role = roleDe(entry);
  let classes: string;
  let contenu: ReactNode;

  if (disposition === "colonnes") {
    classes = cn(
      "grid min-h-[54px] grid-cols-[56px_34px_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.3fr)] items-center gap-3 rounded-2xl border-t border-lin px-3.5 py-1 text-left hover:bg-lin/50",
      selected && "bg-accent-pale",
    );
    contenu = (
      <>
        <span className="font-titre font-bold">{formatHeure(entry.date)}</span>
        <AuditTypeIcon type={entry.type} />
        <span className="min-w-0">
          <span className="block truncate text-corps font-bold">{auteur(entry)}</span>
          {role && <span className="block text-detail text-texte-2">{role}</span>}
        </span>
        <span className="min-w-0 truncate text-corps font-semibold">{entry.action}</span>
        <span className="min-w-0 break-words text-detail leading-tight text-texte-3">{entry.entite.libelle}</span>
      </>
    );
  } else if (disposition === "compacte") {
    classes = cn("flex w-full gap-3 border-t border-lin py-2.5 text-left hover:bg-lin/50", selected && "bg-accent-pale");
    contenu = (
      <>
        <span className="w-[46px] shrink-0 font-titre font-bold">{formatHeure(entry.date)}</span>
        <span className="min-w-0 flex-1 text-corps">
          <span className="block">
            <strong>{auteur(entry)}</strong> · {entry.action}
          </span>
          <span className="block break-words text-detail leading-tight text-texte-2">{entry.entite.libelle}</span>
        </span>
      </>
    );
  } else {
    classes = cn(
      "flex w-full items-start gap-3 rounded-[18px] px-3 py-2.5 text-left",
      selected ? "bg-accent-pale shadow-[0_0_0_2px_var(--action)]" : "bg-surface shadow-[inset_0_0_0_1px_var(--filet)] hover:bg-lin/50",
    );
    contenu = (
      <>
        <AuditTypeIcon type={entry.type} />
        <span className="min-w-0 flex-1">
          <span className="flex justify-between gap-2">
            <span className="font-bold">{entry.action}</span>
            <span className="font-titre text-corps font-bold">{formatHeure(entry.date)}</span>
          </span>
          <span className="block break-words text-detail leading-tight text-texte-3">{entry.entite.libelle}</span>
          <span className="block text-detail text-texte-2">
            par {auteur(entry)}
            {role ? ` · ${role}` : ""}
          </span>
        </span>
      </>
    );
  }

  if (href) {
    return (
      <Link href={href} aria-current={selected ? "true" : undefined} className={classes}>
        {contenu}
      </Link>
    );
  }
  return (
    <button type="button" onClick={() => onSelect?.(entry)} aria-current={selected ? "true" : undefined} className={classes}>
      {contenu}
    </button>
  );
}

/** Valeur « avant » barrée ; un numéro de téléphone n'est jamais coupé. */
function valeurAvant(valeur: string | null) {
  if (!valeur) return <span className="text-texte-2">(vide)</span>;
  return <del className={cn("text-danger-texte", estTelephoneAffiche(valeur) && "whitespace-nowrap")}>{valeur}</del>;
}

/** Valeur « après » en gras, sans soulignement. */
function valeurApres(valeur: string | null) {
  if (!valeur) return <span className="text-texte-2">(vide)</span>;
  return <ins className={cn("font-bold text-honore-fg no-underline", estTelephoneAffiche(valeur) && "whitespace-nowrap")}>{valeur}</ins>;
}

/**
 * Détail d'une entrée : informations sur l'action et changements avant / après — un bloc par champ quand la place
 * manque (mobile, panneau étroit : moins de 576 px, container query), un tableau Champ / Avant / Après sinon.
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
    <div className={cn("@container flex flex-col gap-4", className)}>
      <div className="flex items-center gap-3">
        <AuditTypeIcon type={entry.type} size={48} />
        <div>
          <h2 className="font-titre text-titre-section font-extrabold leading-tight">{entry.action}</h2>
          <p className="text-detail text-texte-2">{TYPE_AUDIT_META[entry.type].label}</p>
        </div>
      </div>
      <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-2 text-corps">
        {meta.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-texte-2">{k}</dt>
            <dd className="m-0">{v}</dd>
          </div>
        ))}
      </dl>

      {entry.changements && entry.changements.length > 0 && (
        <>
          {/* Étroit (mobile, panneau de 380 px) : un bloc par champ, « Avant » puis « Après » (J-Mobile 03). */}
          <ul aria-label={`${entry.changements.length} champ(s) modifié(s), valeurs avant et après`} className="flex flex-col gap-2.5 @xl:hidden">
            {entry.changements.map((c) => (
              <li key={c.champ} className="overflow-hidden rounded-[18px] text-corps shadow-[inset_0_0_0_1px_var(--filet)]">
                <p className="bg-lin px-3 py-2 text-detail font-bold">{c.libelle}</p>
                <p className="flex gap-3 bg-annule-bg/50 px-3 py-2.5">
                  <span className="w-14 shrink-0 pt-px text-detail font-extrabold tracking-wider text-annule-fg">AVANT</span>
                  <span className="min-w-0 break-words">{valeurAvant(c.avant)}</span>
                </p>
                <p className="flex gap-3 bg-honore-bg/50 px-3 py-2.5">
                  <span className="w-14 shrink-0 pt-px text-detail font-extrabold tracking-wider text-honore-fg">APRÈS</span>
                  <span className="min-w-0 break-words">{valeurApres(c.apres)}</span>
                </p>
              </li>
            ))}
          </ul>
          {/* Large : tableau Champ / Avant / Après (J-Bureau). */}
          <div className="hidden overflow-hidden rounded-[18px] shadow-[inset_0_0_0_1px_var(--filet)] @xl:block">
            <table className="w-full border-collapse text-corps">
              <caption className="sr-only">
                {entry.changements.length} champ(s) modifié(s), valeurs avant et après
              </caption>
              <thead>
                <tr className="bg-lin text-left text-detail font-extrabold tracking-wider">
                  <th scope="col" className="px-3 py-2.5">CHAMP</th>
                  <th scope="col" className="px-3 py-2.5 text-annule-fg">AVANT</th>
                  <th scope="col" className="px-3 py-2.5 text-honore-fg">APRÈS</th>
                </tr>
              </thead>
              <tbody>
                {entry.changements.map((c) => (
                  <tr key={c.champ} className="border-t border-lin align-top">
                    <th scope="row" className="px-3 py-3 text-left font-bold">{c.libelle}</th>
                    <td className="bg-annule-bg/50 px-3 py-3">{valeurAvant(c.avant)}</td>
                    <td className="bg-honore-bg/50 px-3 py-3">{valeurApres(c.apres)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {entry.champsInchanges && entry.champsInchanges.length > 0 && (
        <details className="group">
          <summary className="flex min-h-9 cursor-pointer items-center gap-1 text-corps font-bold text-action">
            <Icon name="chevronRight" size={16} className="transition-transform group-open:rotate-90" />
            Champs inchangés ({entry.champsInchanges.length})
          </summary>
          <dl className="mt-1.5 grid grid-cols-[130px_1fr] overflow-hidden rounded-[14px] text-detail text-texte-2 shadow-[inset_0_0_0_1px_var(--filet)]">
            {entry.champsInchanges.map((c) => (
              <div key={c.libelle} className="contents">
                <dt className="border-t border-lin px-3 py-2 first:border-t-0">{c.libelle}</dt>
                <dd className={cn("m-0 border-t border-lin px-3 py-2", c.valeur && estTelephoneAffiche(c.valeur) && "whitespace-nowrap")}>{c.valeur ?? "—"}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}

      <p className="text-detail leading-relaxed text-texte-2">
        Le journal est en lecture seule : aucune entrée ne peut être modifiée ni supprimée, même par un administrateur.
      </p>
    </div>
  );
}

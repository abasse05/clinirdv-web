import Link from "next/link";
import { cn } from "@/lib/cn";
import { formatAge, formatHeure, formatRelatif, nomMedecin, nomPatient } from "@/lib/format";
import { formatInternational } from "@/lib/phone";
import type { RendezVous } from "@/lib/types";
import { STATUT_META, StatusBadge } from "@/components/ui/StatusBadge";
import { Icon } from "@/components/icons/Icon";

type Common = {
  rdv: RendezVous;
  /** Lien vers le détail ; sinon onSelect. */
  href?: string;
  onSelect?: (rdv: RendezVous) => void;
  /** Ce qui est affiché sous le nom : le médecin (secrétaire) ou le motif seul (médecin). */
  point?: "medecin" | "motif";
  selected?: boolean;
  className?: string;
};

function Wrapper({ href, onSelect, rdv, className, children, label }: Common & { children: React.ReactNode; label: string }) {
  if (href) {
    return (
      <Link href={href} aria-label={label} className={cn("min-w-0", className)}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" aria-label={label} onClick={() => onSelect?.(rdv)} className={cn("w-full min-w-0 text-left", className)}>
      {children}
    </button>
  );
}

function ariaLabel(rdv: RendezVous) {
  return `${formatHeure(rdv.debut)}, ${nomPatient(rdv.patient)}, ${nomMedecin(rdv.medecin)}, ${rdv.motif}`;
}

/** Arrivée en salle d'attente : seulement pour un RDV encore planifié. */
function arriveeAffichee(rdv: RendezVous): string | null {
  return rdv.statut === "Planifie" && rdv.arriveLe ? rdv.arriveLe : null;
}

/**
 * Patient arrivé, en attente de consultation : « En salle d’attente · arrivé à 09h20 ».
 * Ce n'est pas un statut (le RDV reste planifié) : libellé + icône, en complément du `StatusBadge`.
 */
export function ArrivalBadge({ arriveLe, className }: { arriveLe: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 max-w-full items-center gap-1 rounded-full bg-succes-pale px-2.5 text-xs font-bold text-honore-fg",
        className,
      )}
    >
      <Icon name="user" size={12} strokeWidth={2.8} className="shrink-0" />
      <span className="truncate">En salle d’attente · arrivé à {formatHeure(arriveLe)}</span>
    </span>
  );
}

/**
 * Carte de rendez-vous pour les listes (agenda jour, journée du médecin, tableau de bord).
 * Les RDV passés (honorés, absents, annulés) sont légèrement estompés.
 */
export function AppointmentCard({ rdv, point = "medecin", selected, ...rest }: Common) {
  const annule = rdv.statut === "Annule";
  const termine = rdv.statut !== "Planifie";
  const sousTitre = point === "medecin" ? `${nomMedecin(rdv.medecin)} · ${rdv.motif}` : rdv.motif;
  const arrivee = arriveeAffichee(rdv);
  const statut = `Statut : ${rdv.statut === "Planifie" ? "planifié" : rdv.statut.toLowerCase()}`;
  return (
    <Wrapper
      {...rest}
      rdv={rdv}
      label={`${ariaLabel(rdv)}. ${statut}${arrivee ? `, en salle d’attente depuis ${formatHeure(arrivee)}` : ""}`}
      className={cn(
        "flex min-h-[62px] items-center gap-3 rounded-carte px-3.5 py-2.5 text-encre transition-colors",
        selected ? "bg-accent-pale shadow-[0_0_0_2px_var(--action)]" : "bg-surface shadow-[inset_0_0_0_1px_var(--filet)] hover:bg-lin/50",
        termine && !selected && "bg-fond opacity-85",
        rest.className,
      )}
    >
      <span className="w-[52px] shrink-0 font-titre text-base font-bold">{formatHeure(rdv.debut)}</span>
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate font-bold", annule && "line-through")}>{nomPatient(rdv.patient)}</span>
        <span className="block truncate text-[13px] text-texte-2">{sousTitre}</span>
        {arrivee && <ArrivalBadge arriveLe={arrivee} className="mt-1" />}
      </span>
      <StatusBadge statut={rdv.statut} />
    </Wrapper>
  );
}

/** Cellule compacte pour la grille semaine (ordinateur). */
export function AppointmentCell({ rdv, selected, ...rest }: Common) {
  const meta = {
    Planifie: "bg-planifie-bg text-planifie-fg",
    Honore: "bg-honore-bg text-honore-fg",
    Annule: "bg-annule-bg text-annule-fg",
    Absent: "bg-absent-bg text-absent-fg",
  }[rdv.statut];
  return (
    <Wrapper
      {...rest}
      rdv={rdv}
      label={ariaLabel(rdv)}
      className={cn(
        "flex h-12 flex-col justify-center rounded-[14px] px-2.5",
        meta,
        selected && "shadow-[0_0_0_2.5px_var(--action)]",
        rest.className,
      )}
    >
      <span className={cn("truncate text-[13px] font-bold text-encre", rdv.statut === "Annule" && "line-through")}>
        {nomPatient(rdv.patient)}
      </span>
      <span className="flex items-center gap-1 text-[11px] font-bold">
        <Icon name={STATUT_META[rdv.statut].icon} size={10} strokeWidth={3} />
        {STATUT_META[rdv.statut].label}
      </span>
    </Wrapper>
  );
}

/**
 * Carte mise en avant « Prochain patient » (médecin) ou « Prochain arrivant » (secrétariat).
 * - `detail="patient"` (défaut) : sexe, âge et motif ; `detail="medecin"` : médecin et spécialité.
 * - `telephone` : ligne supplémentaire avec le téléphone du patient (précédé du motif en mode « medecin »).
 */
export function NextPatientCard({
  rdv,
  maintenant = new Date(),
  titre = "Prochain patient",
  detail = "patient",
  telephone = false,
  actions,
  className,
}: {
  rdv: RendezVous;
  maintenant?: Date;
  titre?: string;
  detail?: "patient" | "medecin";
  telephone?: boolean;
  actions?: React.ReactNode;
  className?: string;
}) {
  const ligneDetail =
    detail === "medecin"
      ? `${nomMedecin(rdv.medecin)} · ${rdv.medecin.specialite}`
      : `${rdv.patient.sexe === "Femme" ? "Femme" : "Homme"} · ${formatAge(rdv.patient.dateNaissance, maintenant)} · ${rdv.motif}`;
  const ligneTelephone = [detail === "medecin" ? rdv.motif : null, formatInternational(rdv.patient.telephone)].filter(Boolean).join(" · ");
  return (
    <section aria-label={titre} className={cn("rounded-[26px] bg-accent-pale p-5 text-encre sm:p-7", className)}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-bold uppercase tracking-wider text-accent-pale-texte">
          {titre} · {formatRelatif(rdv.debut, maintenant)}
        </span>
        <StatusBadge statut={rdv.statut} size="md" />
      </div>
      <p className="mt-2 font-titre text-4xl font-extrabold leading-none sm:text-6xl">{formatHeure(rdv.debut)}</p>
      <p className="mt-1.5 font-titre text-2xl font-bold sm:text-3xl">{nomPatient(rdv.patient)}</p>
      <p className="text-[15px] text-texte-3">{ligneDetail}</p>
      {telephone && <p className="text-[15px] text-texte-3">{ligneTelephone}</p>}
      {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
    </section>
  );
}

/** Créneau libre cliquable (réserver). */
export function FreeSlot({ heure, href, onSelect, className }: { heure?: string; href?: string; onSelect?: () => void; className?: string }) {
  const classes = cn(
    "flex min-h-[50px] items-center gap-3 rounded-carte border-2 border-dotted border-accent/60 px-3.5 text-texte-3 hover:bg-surface",
    className,
  );
  const content = (
    <>
      {heure && <span className="w-[52px] font-titre font-bold">{heure}</span>}
      <span className="flex-1 text-sm font-semibold">Créneau libre</span>
      <span className="flex size-8 items-center justify-center rounded-full bg-structure text-sur-structure">
        <Icon name="plus" size={16} strokeWidth={2.6} />
      </span>
    </>
  );
  const label = heure ? `Réserver le créneau de ${heure}` : "Réserver ce créneau";
  return href ? (
    <Link href={href} aria-label={label} className={classes}>
      {content}
    </Link>
  ) : (
    <button type="button" aria-label={label} onClick={onSelect} className={cn("w-full text-left", classes)}>
      {content}
    </button>
  );
}

/** Ligne « Maintenant · 09h20 » insérée dans une liste chronologique. */
export function NowLine({ heure }: { heure: string }) {
  return (
    <div role="separator" aria-label={`Maintenant, ${heure}`} className="flex items-center gap-2 text-xs font-bold text-action">
      <span className="flex h-6 items-center rounded-full bg-action px-2.5 text-sur-action">Maintenant · {heure}</span>
      <span className="h-0.5 flex-1 rounded bg-action" />
    </div>
  );
}

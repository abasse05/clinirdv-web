import Link from "next/link";
import { cn } from "@/lib/cn";
import { formatAge, formatHeure, formatRelatif, nomMedecin, nomPatient, sexeCourt } from "@/lib/format";
import { formatInternational } from "@/lib/phone";
import type { RendezVous } from "@/lib/types";
import { STATUT_META, StatusBadge } from "@/components/ui/StatusBadge";
import { Icon } from "@/components/icons/Icon";
import { Zigzag, ZigzagCoin } from "@/components/brand/Motif";

type Common = {
  rdv: RendezVous;
  /** Lien vers le détail ; sinon onSelect. */
  href?: string;
  /** Avec `href` : `false` garde la position de défilement (sélection dans une liste, sur ordinateur). */
  scroll?: boolean;
  onSelect?: (rdv: RendezVous) => void;
  /** Ce qui est affiché sous le nom : le médecin (secrétaire) ou le motif seul (médecin). */
  point?: "medecin" | "motif";
  selected?: boolean;
  className?: string;
};

/** Taille du nom et de l'heure en liste : `corps` (défaut) ou `titre-carte` (listes de l'Agenda). */
type TexteListe = "corps" | "titre-carte";

function Wrapper({ href, scroll, onSelect, rdv, className, children, label }: Common & { children: React.ReactNode; label: string }) {
  if (href) {
    return (
      <Link href={href} scroll={scroll} aria-label={label} className={cn("min-w-0", className)}>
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
        "inline-flex h-6 max-w-full items-center gap-1 rounded-full bg-succes-pale px-2.5 text-mini font-bold text-honore-fg",
        className,
      )}
    >
      <Icon name="user" size={12} strokeWidth={2.8} className="shrink-0" />
      <span className="truncate">En salle d’attente · arrivé à {formatHeure(arriveLe)}</span>
    </span>
  );
}

/**
 * Carte de rendez-vous pour les listes. Trois dispositions :
 * - "carte" (défaut) : agenda jour, journée du médecin ; heure, patient, sous-titre (`point`), statut.
 *   Les RDV passés (honorés, absents, annulés) sont légèrement estompés.
 * - "colonnes" : ligne de tableau sur ordinateur, sans estompage :
 *   heure | patient et motif | médecin | statut (C-Bureau-Tableau, « La journée ») ;
 *   avec `point="motif"`, sans la colonne médecin : heure | patient et motif | statut (M-Bureau, « Ma journée »).
 * - "compacte" : ligne courte sur mobile (C-Mobile, « Ensuite ») : heure, patient, « médecin · spécialité », sans statut.
 * L'arrivée en salle d'attente (`ArrivalBadge`) s'affiche dans les trois dispositions.
 * `texte="titre-carte"` (carte, colonnes) : nom et heure en `text-titre-carte`, comme dans l'Agenda.
 */
export function AppointmentCard({
  rdv,
  point = "medecin",
  disposition = "carte",
  texte = "corps",
  selected,
  ...rest
}: Common & { disposition?: "carte" | "colonnes" | "compacte"; texte?: TexteListe }) {
  const annule = rdv.statut === "Annule";
  const termine = rdv.statut !== "Planifie";
  const arrivee = arriveeAffichee(rdv);
  const statut = `Statut : ${rdv.statut === "Planifie" ? "planifié" : rdv.statut.toLowerCase()}`;
  const label = `${ariaLabel(rdv)}. ${statut}${arrivee ? `, en salle d’attente depuis ${formatHeure(arrivee)}` : ""}`;
  const fond = selected ? "bg-accent-pale shadow-[0_0_0_2px_var(--action)]" : "bg-surface shadow-[inset_0_0_0_1px_var(--filet)] hover:bg-lin/50";
  // Jamais tronqué : un nom long passe à la ligne, interligne serré (CLAUDE.md, « Typographie »).
  const grand = texte === "titre-carte" && disposition !== "compacte";
  const tailleHeure = grand ? "text-titre-carte" : "text-corps";
  const nom = (
    <span className={cn("block break-words font-bold leading-tight", grand && "text-titre-carte", annule && "line-through")}>{nomPatient(rdv.patient)}</span>
  );
  const badgeArrivee = arrivee && <ArrivalBadge arriveLe={arrivee} className="mt-1" />;

  if (disposition === "colonnes") {
    const avecMedecin = point === "medecin";
    return (
      <Wrapper
        {...rest}
        rdv={rdv}
        label={label}
        className={cn(
          "grid items-center rounded-carte px-4 py-1.5 text-encre transition-colors",
          avecMedecin
            ? "min-h-[54px] grid-cols-[64px_minmax(0,1.3fr)_minmax(0,1fr)_auto] gap-3.5"
            : "min-h-14 grid-cols-[70px_minmax(0,1fr)_auto] gap-3",
          fond,
          rest.className,
        )}
      >
        <span className={cn("font-titre font-bold", tailleHeure)}>{formatHeure(rdv.debut)}</span>
        <span className="min-w-0">
          {nom}
          <span className="block truncate text-detail text-texte-2">{rdv.motif}</span>
          {badgeArrivee}
        </span>
        {avecMedecin && <span className="truncate text-detail text-texte-3">{nomMedecin(rdv.medecin)}</span>}
        <StatusBadge statut={rdv.statut} />
      </Wrapper>
    );
  }

  if (disposition === "compacte") {
    return (
      <Wrapper {...rest} rdv={rdv} label={label} className={cn("flex items-center gap-3.5 rounded-carte px-4 py-3 text-encre transition-colors", fond, rest.className)}>
        <span className="w-[58px] shrink-0 font-titre text-corps font-bold">{formatHeure(rdv.debut)}</span>
        <span className="min-w-0 flex-1 text-corps">
          {nom}
          <span className="block truncate text-detail text-texte-2">
            {nomMedecin(rdv.medecin)} · {rdv.medecin.specialite}
          </span>
          {badgeArrivee}
        </span>
      </Wrapper>
    );
  }

  const sousTitre = point === "medecin" ? `${nomMedecin(rdv.medecin)} · ${rdv.motif}` : rdv.motif;
  return (
    <Wrapper
      {...rest}
      rdv={rdv}
      label={label}
      className={cn(
        "flex min-h-[58px] items-center gap-3 rounded-carte px-3.5 py-2 text-encre transition-colors",
        fond,
        termine && !selected && "bg-fond opacity-85",
        rest.className,
      )}
    >
      <span className={cn("shrink-0 font-titre font-bold", grand ? "w-[60px]" : "w-[52px]", tailleHeure)}>{formatHeure(rdv.debut)}</span>
      <span className="min-w-0 flex-1">
        {nom}
        <span className="block truncate text-detail text-texte-2">{sousTitre}</span>
        {badgeArrivee}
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
        "flex min-h-12 flex-col justify-center rounded-[14px] px-2.5 py-1",
        meta,
        selected && "shadow-[0_0_0_2.5px_var(--action)]",
        rest.className,
      )}
    >
      <span className={cn("break-words text-detail font-bold leading-tight text-encre", rdv.statut === "Annule" && "line-through")}>
        {nomPatient(rdv.patient)}
      </span>
      <span className="flex items-center gap-1 text-mini font-bold">
        <Icon name={STATUT_META[rdv.statut].icon} size={10} strokeWidth={3} />
        {STATUT_META[rdv.statut].label}
      </span>
    </Wrapper>
  );
}

type NextPatientCommun = {
  rdv: RendezVous;
  maintenant?: Date;
  /** « Prochain patient » (défaut) ou « Prochain arrivant ». */
  titre?: string;
  /** "patient" (défaut) : sexe, âge et motif ; "medecin" : médecin et spécialité. */
  detail?: "patient" | "medecin";
  className?: string;
};

type NextPatientCardProps =
  | (NextPatientCommun & {
      /** "empilee" (défaut, M-Bureau) ; "colonnes" (C-Bureau-Tableau : heure à gauche, filet pointillé, détails et actions à droite). */
      disposition?: "empilee" | "colonnes";
      /** Ligne supplémentaire avec le téléphone du patient (précédé du motif en mode « medecin »). */
      telephone?: boolean;
      /** Ligne libre sous le détail, en "empilee" : « Dernière visite : 12 août 2026 · fiche patient ». */
      complement?: React.ReactNode;
      actions?: React.ReactNode;
      href?: never;
    })
  | (NextPatientCommun & {
      /** "compacte" (C-Mobile) : heure et délai à gauche, filet pointillé, titre, nom et détail à droite ; sans action. */
      disposition: "compacte";
      telephone?: never;
      complement?: never;
      actions?: never;
      href?: never;
    })
  | (NextPatientCommun & {
      /**
       * "entete" (M-Mobile 01) : carte-lien posée dans l'en-tête `DashboardHero` ; titre et badge,
       * heure et nom sur une même ligne de base, puis « H · 34 ans · motif ». Mène au détail (`href`).
       */
      disposition: "entete";
      href: string;
      telephone?: never;
      complement?: never;
      actions?: never;
    });

/**
 * Carte mise en avant « Prochain patient » (médecin) ou « Prochain arrivant » (secrétariat).
 * Quatre dispositions (`disposition`) : "empilee" (défaut, M-Bureau), "colonnes" (C-Bureau-Tableau),
 * "compacte" (C-Mobile) et "entete" (carte-lien de l'en-tête mobile, M-Mobile).
 * Le badge de statut n'apparaît qu'en "empilee" et "entete" ; le décor `ZigzagCoin` qu'en "colonnes".
 */
export function NextPatientCard(props: NextPatientCardProps) {
  const { rdv, maintenant = new Date(), titre = "Prochain patient", detail = "patient", className } = props;
  const relatif = formatRelatif(rdv.debut, maintenant);
  const ligneDetail =
    detail === "medecin"
      ? `${nomMedecin(rdv.medecin)} · ${rdv.medecin.specialite}`
      : `${rdv.patient.sexe === "Femme" ? "Femme" : "Homme"} · ${formatAge(rdv.patient.dateNaissance, maintenant)} · ${rdv.motif}`;

  if (props.disposition === "entete") {
    const nom = nomPatient(rdv.patient);
    const detailCourt = `${sexeCourt(rdv.patient.sexe)} · ${formatAge(rdv.patient.dateNaissance, maintenant)} · ${rdv.motif}`;
    return (
      <Link
        href={props.href}
        aria-label={`${titre}, ${relatif} : ${formatHeure(rdv.debut)}, ${nom}, ${rdv.motif}. Voir le détail.`}
        className={cn("block rounded-bloc bg-accent-pale px-[18px] py-4 text-encre", className)}
      >
        <span className="flex items-center justify-between gap-2">
          <span className="text-detail font-bold uppercase tracking-wider text-accent-pale-texte">
            {titre} · {relatif}
          </span>
          <StatusBadge statut={rdv.statut} />
        </span>
        <span className="mt-1.5 flex min-w-0 items-baseline gap-3">
          <span className="shrink-0 font-titre text-chiffre font-extrabold leading-none">{formatHeure(rdv.debut)}</span>
          <span className="min-w-0 text-balance break-words font-titre text-titre-section font-bold">{nom}</span>
        </span>
        <span className="mt-1 block truncate text-detail text-texte-3">{detailCourt}</span>
      </Link>
    );
  }

  if (props.disposition === "compacte") {
    return (
      <section aria-label={titre} className={cn("flex items-center gap-4 rounded-panneau bg-accent-pale px-5 py-[18px] text-encre", className)}>
        <div className="shrink-0 text-center">
          <p className="font-titre text-chiffre font-extrabold leading-none">{formatHeure(rdv.debut)}</p>
          <p className="mt-1 text-detail font-bold text-accent-pale-texte">{relatif}</p>
        </div>
        <div className="min-w-0 flex-1 border-l-[1.5px] border-dashed border-accent/60 pl-4">
          <p className="text-detail font-bold uppercase tracking-wider text-accent-pale-texte">{titre}</p>
          <p className="mt-0.5 text-balance break-words text-titre-carte font-bold">{nomPatient(rdv.patient)}</p>
          <p className="text-detail text-texte-3">{ligneDetail}</p>
        </div>
      </section>
    );
  }

  // Le numéro n'est jamais coupé (CLAUDE.md, « Typographie ») ; le motif qui le précède passe à la ligne normalement.
  const ligneTelephone = (
    <>
      {detail === "medecin" && `${rdv.motif} · `}
      <span className="whitespace-nowrap">{formatInternational(rdv.patient.telephone)}</span>
    </>
  );
  const actions = props.actions;

  if (props.disposition === "colonnes") {
    // Container query : sous `@md` (28rem de contenu, carte de 508 px padding compris), la colonne du nom
    // serait trop étroite ; la carte s'empile alors (heure, puis nom et détails), sans filet. Au-dessus,
    // elle reste en colonnes (C-Bureau-Tableau à 1024, 1280 et 1440 px) : un nom exceptionnellement long
    // (quatre prénoms ou plus) peut y prendre trois lignes, entier et lisible.
    return (
      <section
        aria-label={titre}
        className={cn("@container relative overflow-hidden rounded-panneau bg-accent-pale px-[30px] py-[26px] text-encre", className)}
      >
        <div className="relative z-10 flex flex-col gap-3 @md:flex-row @md:items-center @md:gap-7">
          <div>
            <p className="text-detail font-bold uppercase tracking-wider text-accent-pale-texte">
              {titre} · {relatif}
            </p>
            <p className="mt-1.5 font-titre text-chiffre-geant font-extrabold leading-none">{formatHeure(rdv.debut)}</p>
          </div>
          <div className="min-w-0 @md:border-l-2 @md:border-dashed @md:border-accent/60 @md:pl-7">
            <p className="text-balance break-words font-titre text-titre-ecran font-bold">{nomPatient(rdv.patient)}</p>
            <p className="mt-0.5 text-corps text-texte-3">{ligneDetail}</p>
            {props.telephone && <p className="text-corps text-texte-3">{ligneTelephone}</p>}
            {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
          </div>
        </div>
        <ZigzagCoin />
      </section>
    );
  }

  return (
    <section aria-label={titre} className={cn("rounded-panneau bg-accent-pale p-5 text-encre sm:p-7", className)}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-detail font-bold uppercase tracking-wider text-accent-pale-texte">
          {titre} · {relatif}
        </span>
        <StatusBadge statut={rdv.statut} size="md" />
      </div>
      <p className="mt-2 font-titre text-chiffre font-extrabold leading-none sm:text-chiffre-geant">{formatHeure(rdv.debut)}</p>
      <p className="mt-1 text-balance break-words font-titre text-titre-section font-bold sm:text-titre-ecran">{nomPatient(rdv.patient)}</p>
      <p className="mt-0.5 text-corps text-texte-3">{ligneDetail}</p>
      {props.telephone && <p className="text-corps text-texte-3">{ligneTelephone}</p>}
      {props.complement && <p className="text-detail text-texte-3">{props.complement}</p>}
      {actions && <div className="mt-[18px] flex flex-wrap gap-2">{actions}</div>}
    </section>
  );
}

/**
 * Créneau libre d'une liste chronologique.
 * - `reservable` (défaut) : lien ou bouton « Réserver le créneau de 11h00 », avec le « + » ;
 * - `reservable={false}` : simple mention, sans action (journée du médecin, qui ne prend pas de RDV).
 * - `disposition="colonnes"` : aligné sur `AppointmentCard disposition="colonnes"` (colonne d'heure de 70 px).
 * - `disposition="cellule"` : cellule de la grille semaine (C-Bureau-Agenda), même hauteur minimale
 *   qu'`AppointmentCell` : « + Libre » en pointillé, sans heure (elle est en tête de ligne).
 * `label` remplace le libellé accessible (« Réserver le créneau du mardi 8 décembre à 11h00 »).
 * `texte="titre-carte"` : heure en `text-titre-carte`, alignée sur `AppointmentCard texte="titre-carte"` (Agenda).
 */
export function FreeSlot({
  heure,
  href,
  onSelect,
  reservable = true,
  disposition = "carte",
  label,
  texte = "corps",
  className,
}: {
  heure?: string;
  href?: string;
  onSelect?: () => void;
  reservable?: boolean;
  disposition?: "carte" | "colonnes" | "cellule";
  label?: string;
  texte?: TexteListe;
  className?: string;
}) {
  const colonnes = disposition === "colonnes";
  const libelle = label ?? (heure ? `Réserver le créneau de ${heure}` : "Réserver ce créneau");

  if (disposition === "cellule") {
    const classesCellule = cn(
      "flex min-h-12 items-center justify-center gap-1 rounded-[14px] border-2 border-dotted border-accent/60 px-1 text-detail font-bold text-texte-3",
      reservable && "hover:bg-surface",
      className,
    );
    if (!reservable) return <div className={classesCellule}>Libre</div>;
    const contenu = (
      <>
        <Icon name="plus" size={12} strokeWidth={2.6} />
        Libre
      </>
    );
    return href ? (
      <Link href={href} aria-label={libelle} className={classesCellule}>
        {contenu}
      </Link>
    ) : (
      <button type="button" aria-label={libelle} onClick={onSelect} className={cn("w-full", classesCellule)}>
        {contenu}
      </button>
    );
  }

  const grand = texte === "titre-carte";
  const heureEl = heure && (
    <span className={cn("shrink-0 font-titre font-bold", colonnes ? "w-[70px]" : grand ? "w-[60px]" : "w-[52px]", grand && "text-titre-carte")}>{heure}</span>
  );

  if (!reservable) {
    return (
      <div
        className={cn(
          "flex items-center rounded-2xl border-2 border-dotted border-accent/60 text-corps text-texte-2",
          // Ordinateur (M-Bureau) : grille 70 px | texte, comme les lignes ; mobile (M-Mobile) : 44 px.
          colonnes ? "min-h-[46px] px-4" : "min-h-11 gap-3 px-3.5",
          className,
        )}
      >
        {heureEl}
        <span className="flex-1">Créneau libre</span>
      </div>
    );
  }

  const classes = cn(
    "flex min-h-[50px] items-center rounded-carte border-2 border-dotted border-accent/60 text-texte-3 hover:bg-surface",
    colonnes ? "px-4" : "gap-3 px-3.5",
    className,
  );
  const content = (
    <>
      {heureEl}
      <span className="flex-1 text-corps font-semibold">Créneau libre</span>
      <span className="flex size-8 items-center justify-center rounded-full bg-structure text-sur-structure">
        <Icon name="plus" size={16} strokeWidth={2.6} />
      </span>
    </>
  );
  return href ? (
    <Link href={href} aria-label={libelle} className={classes}>
      {content}
    </Link>
  ) : (
    <button type="button" aria-label={libelle} onClick={onSelect} className={cn("w-full text-left", classes)}>
      {content}
    </button>
  );
}

/** Cellule « Fermé » de la grille semaine : aucun médecin affiché ne consulte à cette heure ce jour-là. */
export function ClosedCell({ className }: { className?: string }) {
  return (
    <div className={cn("flex min-h-12 items-center justify-center rounded-[14px] bg-lin px-1 text-detail text-texte-2", className)}>
      Fermé
    </div>
  );
}

/** Pause d'un médecin dans une liste chronologique : « Pause · 12h00 – 14h00 », entre deux zigzags. */
export function PauseRow({ debut, fin, className }: { debut: string; fin: string; className?: string }) {
  return (
    <div
      role="separator"
      aria-label={`Pause de ${debut} à ${fin}`}
      className={cn("flex items-center justify-center gap-3 py-0.5 text-detail font-semibold text-texte-2", className)}
    >
      <Zigzag /> Pause · {debut} – {fin} <Zigzag />
    </div>
  );
}

/** Ligne « Maintenant · 09h20 » insérée dans une liste chronologique. */
export function NowLine({ heure }: { heure: string }) {
  return (
    <div role="separator" aria-label={`Maintenant, ${heure}`} className="flex items-center gap-2 text-detail font-bold text-action">
      <span className="flex h-6 items-center rounded-full bg-action px-2.5 text-sur-action">Maintenant · {heure}</span>
      <span className="h-0.5 flex-1 rounded bg-action" />
    </div>
  );
}

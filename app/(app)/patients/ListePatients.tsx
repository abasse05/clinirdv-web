import Link from "next/link";
import { Icon } from "@/components/icons/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClasses } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { formatAge, formatDateCourte, formatHeure, formatNombre, nomPatient, sexeCourt } from "@/lib/format";
import { jourIso } from "@/lib/horloge";
import { formatInternational } from "@/lib/phone";
import type { PatientListe, RepereRdv, Sexe } from "@/lib/types";

/*
 * Blocs de la liste des patients (P-Mobile 01, P-Bureau, BL-Patients) : ligne de patient en carte (mobile)
 * ou en colonnes (ordinateur), pagination. Blocs propres à l'écran, pas des composants du kit.
 * Un nom n'est jamais tronqué (passe à la ligne), un numéro n'est jamais coupé.
 */

/** Même fond que les lignes de RDV (`AppointmentCard`) : surface à filet, ou accent pâle cerclé si sélectionnée. */
const fond = (selected: boolean) =>
  selected ? "bg-accent-pale shadow-[0_0_0_2px_var(--action)]" : "bg-surface shadow-[inset_0_0_0_1px_var(--filet)] hover:bg-lin/50";

/** « F » à l'écran, « Femme » pour les lecteurs d'écran. */
function SexeCourt({ sexe }: { sexe: Sexe }) {
  return (
    <>
      <span aria-hidden="true">{sexeCourt(sexe)}</span>
      <span className="sr-only">{sexe}</span>
    </>
  );
}

/**
 * Repère de RDV d'une ligne : « 7 déc. 2026 », « Aujourd’hui 09h30 », « 7 déc. 2026 (absente) ».
 * `null` si aucun RDV.
 */
export function texteRepere(repere: RepereRdv | null, aujourdhui: string, sexe: Sexe): string | null {
  if (!repere) return null;
  const quand = jourIso(new Date(repere.debut)) === aujourdhui ? `Aujourd’hui ${formatHeure(repere.debut)}` : formatDateCourte(repere.debut);
  return repere.statut === "Absent" ? `${quand} (${sexe === "Femme" ? "absente" : "absent"})` : quand;
}

function Repere({ libelle, texte, fort = false }: { libelle: string; texte: string | null; fort?: boolean }) {
  return (
    <span className={cn("min-w-0 text-detail", fort && texte ? "font-bold text-encre" : "text-texte-3")}>
      <span className="sr-only">{libelle} : </span>
      {texte ?? (
        <>
          <span aria-hidden="true">—</span>
          <span className="sr-only">aucun</span>
        </>
      )}
    </span>
  );
}

/** Grille commune à l'en-tête et aux lignes : la colonne « Sexe · âge » n'apparaît que si la liste est assez large. */
const GRILLE =
  "grid grid-cols-[minmax(0,1.6fr)_128px_minmax(0,1fr)_minmax(0,1fr)] gap-3 @3xl:grid-cols-[minmax(0,1.6fr)_88px_128px_minmax(0,1fr)_minmax(0,1fr)]";

/** En-tête des colonnes (ordinateur), décoratif : chaque cellule porte son libellé pour les lecteurs d'écran. */
export function EnteteColonnes() {
  return (
    <div aria-hidden="true" className={cn(GRILLE, "px-4 pb-1 text-detail font-bold uppercase tracking-wider text-texte-2")}>
      <span>Patient</span>
      <span className="hidden @3xl:block">Sexe · âge</span>
      <span>Téléphone</span>
      <span>Dernier RDV</span>
      <span>Prochain RDV</span>
    </div>
  );
}

/**
 * Ligne de patient, lien vers sa fiche.
 * - "carte" (mobile) : avatar, nom, « téléphone · F · 45 ans », chevron ;
 * - "colonnes" (ordinateur) : patient | sexe · âge | téléphone | dernier RDV | prochain RDV ; sous 768 px de liste,
 *   le sexe et l'âge passent sous le nom.
 */
export function LignePatient({
  patient,
  href,
  disposition,
  selected = false,
  maintenant,
  aujourdhui,
}: {
  patient: PatientListe;
  href: string;
  disposition: "carte" | "colonnes";
  selected?: boolean;
  maintenant: Date;
  aujourdhui: string;
}) {
  const nom = nomPatient(patient);
  const age = formatAge(patient.dateNaissance, maintenant);
  const telephone = <span className="whitespace-nowrap">{formatInternational(patient.telephone)}</span>;

  if (disposition === "carte") {
    return (
      <Link href={href} className={cn("flex min-h-[68px] items-center gap-3 rounded-carte px-3.5 py-2.5 text-encre transition-colors", fond(selected))}>
        <Avatar nom={nom} />
        <span className="min-w-0 flex-1">
          <span className="block break-words font-bold leading-tight">{nom}</span>
          <span className="mt-0.5 block text-detail text-texte-2">
            {telephone} · <SexeCourt sexe={patient.sexe} /> · {age}
          </span>
        </span>
        <Icon name="chevronRight" className="shrink-0 text-texte-3" />
      </Link>
    );
  }

  return (
    <Link
      href={href}
      scroll={false}
      aria-current={selected ? "true" : undefined}
      className={cn(GRILLE, "min-h-14 items-center rounded-carte px-4 py-2 text-encre transition-colors", fond(selected))}
    >
      <span className="flex min-w-0 items-center gap-3">
        <Avatar nom={nom} size="sm" />
        <span className="min-w-0">
          <span className="block break-words font-bold leading-tight">{nom}</span>
          <span className="block text-detail text-texte-2 @3xl:hidden">
            <SexeCourt sexe={patient.sexe} /> · {age}
          </span>
        </span>
      </span>
      <span className="hidden text-detail text-texte-3 @3xl:block">
        <SexeCourt sexe={patient.sexe} /> · {age}
      </span>
      <span className="text-detail text-texte-3">{telephone}</span>
      <Repere libelle="Dernier RDV" texte={texteRepere(patient.dernierRdv, aujourdhui, patient.sexe)} />
      <Repere libelle="Prochain RDV" texte={texteRepere(patient.prochainRdv, aujourdhui, patient.sexe)} fort />
    </Link>
  );
}

/** « 1 – 20 sur 35 » et boutons Page précédente / suivante (44 px). Rien s'il n'y a qu'une page. */
export function Pagination({ page, taillePage, total, lienPage }: { page: number; taillePage: number; total: number; lienPage: (page: number) => string }) {
  if (total <= taillePage) return null;
  const premier = (page - 1) * taillePage + 1;
  const dernier = Math.min(page * taillePage, total);
  const pages = Math.ceil(total / taillePage);
  const bouton = (cible: number, libelle: string, icone: "chevronLeft" | "chevronRight") => {
    const classes = buttonClasses({ variant: "secondaire", size: "sm", className: "w-11 shrink-0 px-0" });
    return cible >= 1 && cible <= pages ? (
      <Link href={lienPage(cible)} aria-label={libelle} className={classes}>
        <Icon name={icone} />
      </Link>
    ) : (
      <span role="link" aria-disabled="true" aria-label={libelle} className={cn(classes, "cursor-not-allowed opacity-60")}>
        <Icon name={icone} />
      </span>
    );
  };
  return (
    <nav aria-label="Pages de la liste" className="flex items-center justify-between gap-3 pt-2">
      <p className="text-detail text-texte-2">
        {premier > dernier ? `Page ${page}` : `${premier} – ${dernier}`} sur {formatNombre(total)}
      </p>
      <div className="flex items-center gap-2">
        {bouton(page - 1, "Page précédente", "chevronLeft")}
        {bouton(page + 1, "Page suivante", "chevronRight")}
      </div>
    </nav>
  );
}

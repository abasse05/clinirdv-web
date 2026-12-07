import { cn } from "@/lib/cn";
import { formatHeure, nomMedecin, nomPatient } from "@/lib/format";
import { MOTIF_ANNULATION_LIBELLES, STATUTS_RDV, type MedecinResume, type RendezVous, type StatutRdv } from "@/lib/types";
import { Icon } from "@/components/icons/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { STATUT_META } from "@/components/ui/StatusBadge";

/*
 * Résumé d'une journée (tableaux de bord secrétariat et médecin) :
 * compteurs par statut, annulations du jour, médecins présents.
 * Les lignes ne portent pas d'élément de liste : les placer dans un <ul>/<li> côté écran.
 */

/** Présentation d'une ligne : carte isolée (mobile) ou ligne séparée par un filet dans un panneau (ordinateur). */
type Presentation = "carte" | "ligne";

const PRESENTATION: Record<Presentation, string> = {
  carte: "rounded-carte bg-surface px-4 py-3 shadow-[inset_0_0_0_1px_var(--filet)]",
  ligne: "border-t border-lin py-2.5",
};

/** Annulation du jour : « Dosso Karim · 10h30 », puis le commentaire ou le motif. */
export function CancelledRow({ rdv, presentation = "carte", className }: { rdv: RendezVous; presentation?: Presentation; className?: string }) {
  const note = rdv.commentaireAnnulation || (rdv.motifAnnulation ? MOTIF_ANNULATION_LIBELLES[rdv.motifAnnulation] : null);
  return (
    <div className={cn("flex items-center gap-3 text-encre", PRESENTATION[presentation], className)}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-danger-pale text-danger">
        <Icon name="close" size={16} strokeWidth={2.6} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">
          <span className="sr-only">Annulé : </span>
          {nomPatient(rdv.patient)} · {formatHeure(rdv.debut)}
        </span>
        {note && <span className="block text-[13px] text-texte-2">{note}</span>}
      </span>
    </div>
  );
}

/** Médecin en consultation aujourd'hui, avec son nombre de RDV (non annulés). */
export function DoctorPresenceRow({ medecin, nombreRdv, className }: { medecin: MedecinResume; nombreRdv: number; className?: string }) {
  const nom = nomMedecin(medecin);
  return (
    <div className={cn("flex items-center gap-3 py-2 text-encre", className)}>
      <Avatar nom={nom} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold">{nom}</span>
        <span className="block truncate text-[13px] text-texte-2">{medecin.specialite}</span>
      </span>
      <span className="shrink-0 text-[13px] font-bold text-texte-3">
        <span aria-hidden="true">{nombreRdv} RDV</span>
        <span className="sr-only">
          {nombreRdv} rendez-vous
        </span>
      </span>
    </div>
  );
}

/** « 11 à venir », « 1 honoré », « 2 honorés »… (zéro au singulier, comme en français). */
function libelleCompteur(statut: StatutRdv, n: number): string {
  if (statut === "Planifie") return `${n} à venir`;
  const mot = { Honore: "honoré", Annule: "annulé", Absent: "absent" }[statut];
  return `${n} ${mot}${n > 1 ? "s" : ""}`;
}

/**
 * Pastilles « 11 à venir · 3 honorés · 3 annulés · 2 absents » (icône + libellé, jamais la couleur seule).
 * - `surface="structure"` : posées sur un en-tête `bg-structure` (voile), annulés mis en évidence ;
 * - `surface="clair"` : couleurs des statuts, sur fond clair.
 */
export function DayCounters({
  compteurs,
  surface = "clair",
  className,
}: {
  compteurs: Record<StatutRdv, number>;
  surface?: "structure" | "clair";
  className?: string;
}) {
  return (
    <ul aria-label="Rendez-vous du jour par statut" className={cn("flex flex-wrap gap-1.5", className)}>
      {STATUTS_RDV.map((statut) => {
        const meta = STATUT_META[statut];
        const tons =
          surface === "clair"
            ? meta.classes
            : statut === "Annule"
              ? "bg-annule-bg text-annule-fg"
              : "bg-voile-fort text-sur-structure";
        return (
          <li
            key={statut}
            className={cn("inline-flex h-[30px] items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold", tons, statut === "Annule" && "font-bold")}
          >
            <Icon name={meta.icon} size={12} strokeWidth={2.8} />
            {libelleCompteur(statut, compteurs[statut])}
          </li>
        );
      })}
    </ul>
  );
}

/** Compteurs par statut d'une liste de RDV (tous statuts présents, à 0 au besoin). */
export function compterParStatut(rdvs: readonly RendezVous[]): Record<StatutRdv, number> {
  const compteurs: Record<StatutRdv, number> = { Planifie: 0, Honore: 0, Annule: 0, Absent: 0 };
  for (const r of rdvs) compteurs[r.statut] += 1;
  return compteurs;
}

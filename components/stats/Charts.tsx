import { cn } from "@/lib/cn";

/*
 * Graphiques de la vue d'ensemble Admin (AD-Bureau, M-Mobile 05), en CSS et jetons seulement.
 * Le dessin est masqué aux lecteurs d'écran (`aria-hidden`) ; un tableau équivalent, masqué visuellement
 * (`sr-only`), donne chaque valeur. Le titre visible (h2) reste à l'écran qui les place.
 */

export type ColonneHistogramme = {
  cle: string;
  /** Libellé sous la barre, sur ordinateur : « Lun 7 », « 08h », « S49 ». */
  libelle: string;
  /** Libellé sous la barre, sous 1024 px (« lun ») ; `libelle` par défaut. */
  libelleCourt?: string;
  /** Libellé lu dans le tableau : « lundi 7 décembre (aujourd’hui) », « de 08h à 09h ». */
  libelleLong: string;
  valeur: number;
  /** Barre mise en avant (aujourd'hui, heure ou semaine en cours) ; le préciser aussi dans `libelleLong`. */
  misEnAvant?: boolean;
};

/**
 * Histogramme en colonnes : RDV par jour (Semaine), par heure (Jour) ou par semaine (Mois).
 * Barres proportionnelles au maximum, valeur au-dessus, libellé dessous ; une valeur 0 donne un trait.
 * Hauteur 140 px sous 1024 px (M-Mobile 05), 210 px au-delà (AD-Bureau).
 */
export function Histogram({
  titre,
  enTeteColonne,
  enTeteValeur = "RDV",
  colonnes,
  className,
}: {
  /** Légende du tableau lu par les lecteurs d'écran, ex. « RDV par jour, semaine 50 ». */
  titre: string;
  /** En-tête de la première colonne du tableau : « Jour », « Heure », « Semaine ». */
  enTeteColonne: string;
  enTeteValeur?: string;
  colonnes: ColonneHistogramme[];
  className?: string;
}) {
  const max = Math.max(1, ...colonnes.map((c) => c.valeur));
  return (
    <div className={className}>
      <table className="sr-only">
        <caption>{titre}</caption>
        <thead>
          <tr>
            <th scope="col">{enTeteColonne}</th>
            <th scope="col">{enTeteValeur}</th>
          </tr>
        </thead>
        <tbody>
          {colonnes.map((c) => (
            <tr key={c.cle}>
              <th scope="row">{c.libelleLong}</th>
              <td>{c.valeur}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div aria-hidden="true" className="flex h-[140px] items-stretch gap-2 lg:h-[210px] lg:gap-2.5">
        {colonnes.map((c) => (
          <div key={c.cle} className="flex min-w-0 flex-1 flex-col items-center gap-1 lg:gap-1.5">
            <span className="text-mini font-bold lg:text-corps">{c.valeur}</span>
            <span className="flex min-h-0 w-full flex-1 items-end justify-center">
              <span
                className={cn(
                  "w-full rounded-lg lg:w-[70%] lg:rounded-b-sm lg:rounded-t-lg",
                  c.valeur === 0 ? "bg-lin" : c.misEnAvant ? "bg-action" : "bg-action/30",
                )}
                style={{ height: c.valeur === 0 ? 4 : `${(c.valeur / max) * 100}%` }}
              />
            </span>
            <span className="max-w-full truncate text-mini text-texte-2 lg:text-detail">
              <span className="lg:hidden">{c.libelleCourt ?? c.libelle}</span>
              <span className="hidden lg:inline">{c.libelle}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export type LigneBarre = {
  cle: string;
  /** « Dr N’Guessan Paul » */
  libelle: string;
  valeur: number;
  /** Nombre secondaire (annulations), affiché à droite du libellé via `formatComplement`. */
  complement?: number;
};

/**
 * Barres horizontales : activité par médecin (AD-Bureau). Libellé et complément sur une ligne, jauge
 * proportionnelle au maximum dessous, total à droite.
 */
export function BarList({
  titre,
  enTetes,
  lignes,
  formatComplement = (n) => String(n),
  className,
}: {
  /** Légende du tableau lu par les lecteurs d'écran, ex. « Activité par médecin, semaine 50 ». */
  titre: string;
  /** En-têtes du tableau : { libelle: "Médecin", valeur: "RDV", complement: "Annulés" }. */
  enTetes: { libelle: string; valeur: string; complement?: string };
  lignes: LigneBarre[];
  /** Texte visible du complément : (2) → « 2 annul. ». Le tableau lit le nombre seul. */
  formatComplement?: (n: number) => string;
  className?: string;
}) {
  const max = Math.max(1, ...lignes.map((l) => l.valeur));
  const avecComplement = enTetes.complement !== undefined;
  return (
    <div className={className}>
      <table className="sr-only">
        <caption>{titre}</caption>
        <thead>
          <tr>
            <th scope="col">{enTetes.libelle}</th>
            <th scope="col">{enTetes.valeur}</th>
            {avecComplement && <th scope="col">{enTetes.complement}</th>}
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={l.cle}>
              <th scope="row">{l.libelle}</th>
              <td>{l.valeur}</td>
              {avecComplement && <td>{l.complement ?? 0}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      <div aria-hidden="true">
        {lignes.map((l) => (
          <div key={l.cle} className="grid grid-cols-[minmax(0,1fr)_46px] items-center gap-2.5 py-1.5">
            <div className="min-w-0">
              <div className="flex justify-between gap-2 text-corps">
                <span className="truncate font-bold">{l.libelle}</span>
                {l.complement !== undefined && <span className="shrink-0 text-texte-2">{formatComplement(l.complement)}</span>}
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-lin">
                <div className="h-full rounded-full bg-structure" style={{ width: `${(l.valeur / max) * 100}%` }} />
              </div>
            </div>
            <span className="text-right font-titre text-titre-section font-extrabold">{l.valeur}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

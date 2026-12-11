"use client";

import Link from "next/link";
import { AppointmentCard, AppointmentCell, ClosedCell, FreeSlot, NowLine, PauseRow } from "@/components/rdv/AppointmentCard";
import { cn } from "@/lib/cn";
import { formatCompte, formatDateLongue, formatHeure, formatJour, formatPeriode } from "@/lib/format";
import { lienReservation, type CreneauLibre, type JourAgenda, type SemaineAgenda } from "@/lib/agenda";

/*
 * Listes de l'Agenda : journée chronologique (mobile et ordinateur), semaine empilée (mobile)
 * et grille de la semaine (ordinateur, maquette C-Bureau-Agenda).
 */

type Commun = {
  maintenant: Date;
  /** Secrétaire et Admin : un créneau libre à venir mène à la prise de RDV. Médecin : simple mention. */
  peutReserver: boolean;
  /** Lien vers le détail d'un RDV (`?rdv=`). */
  lienRdv: (id: string) => string;
  /** Noms des médecins (« Dr Bamba Fatou ») par identifiant, pour les libellés des créneaux libres. */
  nomsMedecins: Map<string, string>;
  /** Page où revenir après la prise de RDV (l'agenda tel qu'il est affiché). */
  lienRetour: string;
};

/** Créneau réservable : par la secrétaire ou l'admin, et pas encore commencé. */
function reservable(creneau: CreneauLibre, { peutReserver, maintenant }: Pick<Commun, "peutReserver" | "maintenant">): boolean {
  return peutReserver && Date.parse(creneau.debut) > maintenant.getTime();
}

/** « Réserver le créneau de 11h00 avec Dr Bamba Fatou » ou « … (3 médecins libres) ». */
function libelleReservation(creneau: CreneauLibre, quand: string, nomsMedecins: Map<string, string>): string {
  const [seul] = creneau.medecinIds;
  if (creneau.medecinIds.length === 1) return `Réserver le créneau ${quand} avec ${nomsMedecins.get(seul) ?? "le médecin"}`;
  return `Réserver le créneau ${quand} (${formatCompte(creneau.medecinIds.length, "médecin libre", "médecins libres")})`;
}

/** Journée chronologique : RDV, créneaux libres, pauses et ligne « Maintenant ». */
export function ListeJour({
  jour,
  disposition,
  avecMedecin,
  selectionId = null,
  ...commun
}: Commun & {
  jour: JourAgenda;
  disposition: "carte" | "colonnes";
  /** Plusieurs médecins affichés : le médecin apparaît sur chaque RDV. */
  avecMedecin: boolean;
  selectionId?: string | null;
}) {
  const bureau = disposition === "colonnes";
  return (
    <ol className="flex flex-col gap-2">
      {jour.elements.map((e) => {
        switch (e.type) {
          case "rdv":
            return (
              <li key={e.rdv.id}>
                <AppointmentCard
                  rdv={e.rdv}
                  point={avecMedecin ? "medecin" : "motif"}
                  disposition={disposition}
                  texte="titre-carte"
                  href={commun.lienRdv(e.rdv.id)}
                  scroll={bureau ? false : undefined}
                  selected={e.rdv.id === selectionId}
                  className="w-full"
                />
              </li>
            );
          case "libre": {
            const heure = formatHeure(e.creneau.debut);
            const ouvert = reservable(e.creneau, commun);
            return (
              <li key={`libre-${e.creneau.debut}`}>
                <FreeSlot
                  heure={heure}
                  texte="titre-carte"
                  disposition={disposition}
                  reservable={ouvert}
                  href={ouvert ? lienReservation(e.creneau, commun.lienRetour) : undefined}
                  label={ouvert ? libelleReservation(e.creneau, `de ${heure}`, commun.nomsMedecins) : undefined}
                />
              </li>
            );
          }
          case "pause":
            return (
              <li key={`pause-${e.debut}`}>
                <PauseRow debut={formatHeure(e.debut)} fin={formatHeure(e.fin)} />
              </li>
            );
          case "maintenant":
            return (
              <li key="maintenant">
                <NowLine heure={formatHeure(commun.maintenant)} />
              </li>
            );
        }
      })}
    </ol>
  );
}

/** « 9 RDV · 3 créneaux libres » */
export function resumeAgenda(nombreRdv: number, nombreLibres: number): string {
  return `${nombreRdv} RDV · ${formatCompte(nombreLibres, "créneau libre", "créneaux libres")}`;
}

/**
 * Semaine sur mobile (pas de maquette) : un bloc par jour, du lundi au samedi, avec ses RDV ;
 * le titre du jour mène à la vue jour (créneaux libres, pause, « Maintenant »).
 */
export function SemaineMobile({
  semaine,
  jours,
  aujourdhui,
  avecMedecin,
  lienJour,
  lienRdv,
}: {
  semaine: SemaineAgenda;
  jours: JourAgenda[];
  aujourdhui: string;
  avecMedecin: boolean;
  lienJour: (jour: string) => string;
  lienRdv: (id: string) => string;
}) {
  return (
    <div className="flex flex-col gap-5">
      {semaine.jours.map((j, i) => {
        const rdvs = jours[i]?.rdvs ?? [];
        const titreId = `agenda-jour-${j.jour}`;
        return (
          <section key={j.jour} aria-labelledby={titreId} className="flex flex-col gap-2">
            <Link href={lienJour(j.jour)} className="flex min-h-11 items-center justify-between gap-3 px-1">
              <span className="min-w-0">
                <span id={titreId} className="block font-titre text-titre-section font-bold">
                  {formatPeriode("jour", { du: j.jour, au: j.jour }, "court")}
                  {j.jour === aujourdhui && <span className="ml-2 align-middle text-detail font-bold text-action">Aujourd’hui</span>}
                </span>
                <span className="block text-detail text-texte-2">
                  {j.consultation || j.nombreRdv > 0 ? resumeAgenda(j.nombreRdv, j.nombreLibres) : "Pas de consultation"}
                </span>
              </span>
              <span className="shrink-0 text-detail font-bold text-action">Voir le jour</span>
            </Link>
            {rdvs.length > 0 && (
              <ol className="flex flex-col gap-2">
                {rdvs.map((rdv) => (
                  <li key={rdv.id}>
                    <AppointmentCard rdv={rdv} point={avecMedecin ? "medecin" : "motif"} texte="titre-carte" href={lienRdv(rdv.id)} className="w-full" />
                  </li>
                ))}
              </ol>
            )}
          </section>
        );
      })}
    </div>
  );
}

/**
 * Grille de la semaine (C-Bureau-Agenda) : une colonne d'heures, puis lundi → samedi.
 * Tableau à cellules de hauteur variable : un nom long ou plusieurs RDV à la même heure agrandissent la ligne.
 * Une cellule peut porter un RDV annulé et le créneau libre qu'il a rendu.
 */
export function GrilleSemaine({
  semaine,
  aujourdhui,
  selectionId,
  lienJour,
  ...commun
}: Commun & {
  semaine: SemaineAgenda;
  aujourdhui: string;
  selectionId: string | null;
  lienJour: (jour: string) => string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] table-fixed border-separate border-spacing-[5px]">
        <caption className="sr-only">Rendez-vous de la semaine, par heure et par jour</caption>
        <colgroup>
          <col className="w-[58px]" />
          {semaine.jours.map((j) => (
            <col key={j.jour} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <td />
            {semaine.jours.map((j) => {
              const { court, numero } = formatJour(j.jour);
              const actif = j.jour === aujourdhui;
              return (
                <th key={j.jour} scope="col" className="p-0 font-normal">
                  <Link
                    href={lienJour(j.jour)}
                    scroll={false}
                    aria-label={`${formatDateLongue(j.jour)}${actif ? ", aujourd’hui" : ""} : voir le jour, ${resumeAgenda(j.nombreRdv, j.nombreLibres)}`}
                    className={cn(
                      "flex h-[52px] flex-col items-center justify-center rounded-2xl transition-colors",
                      actif ? "bg-action text-sur-action" : "bg-lin text-encre hover:bg-filet",
                    )}
                  >
                    <span className="text-mini font-semibold">{court}</span>
                    <span className="font-titre text-titre-section font-extrabold leading-none">{numero}</span>
                  </Link>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {semaine.lignes.map((ligne) => {
            if (ligne.type === "pause") {
              return (
                <tr key={`pause-${ligne.debut}`}>
                  <td colSpan={7} className="p-0 py-1">
                    <PauseRow debut={formatHeure(ligne.debut)} fin={formatHeure(ligne.fin)} />
                  </td>
                </tr>
              );
            }
            const heure = formatHeure(ligne.debut);
            return (
              <tr key={ligne.debut}>
                <th scope="row" className="p-0 pt-3 text-left align-top font-titre text-corps font-bold text-texte-2">
                  {heure}
                </th>
                {ligne.cellules.map((cellule, i) => {
                  const jour = semaine.jours[i].jour;
                  const quand = `du ${formatDateLongue(jour)} à ${heure}`;
                  const ouvert = cellule.libre !== null && reservable(cellule.libre, commun);
                  return (
                    <td key={jour} className="p-0 align-top">
                      <div className="flex flex-col gap-1">
                        {cellule.rdvs.map((rdv) => (
                          <AppointmentCell key={rdv.id} rdv={rdv} href={commun.lienRdv(rdv.id)} scroll={false} selected={rdv.id === selectionId} />
                        ))}
                        {cellule.libre && (
                          <FreeSlot
                            disposition="cellule"
                            reservable={ouvert}
                            href={ouvert ? lienReservation(cellule.libre, commun.lienRetour) : undefined}
                            label={ouvert ? libelleReservation(cellule.libre, quand, commun.nomsMedecins) : undefined}
                          />
                        )}
                        {cellule.ferme && <ClosedCell />}
                      </div>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

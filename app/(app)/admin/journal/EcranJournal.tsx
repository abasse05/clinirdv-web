"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AuditDiff, AuditRow, TYPE_AUDIT_META } from "@/components/audit/AuditDiff";
import { useAujourdhui } from "@/components/horloge/HorlogeProvider";
import { Icon } from "@/components/icons/Icon";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Input, Select } from "@/components/ui/Input";
import { Chip } from "@/components/ui/Segmented";
import { EmptyState, SkeletonList } from "@/components/ui/States";
import { ApiError } from "@/lib/api";
import {
  ETAT_JOURNAL_DEFAUT,
  PERIODES_JOURNAL,
  PERIODE_JOURNAL_LIBELLES,
  TAILLE_PAGE_JOURNAL,
  filtreDeJournal,
  grouperParJour,
  lienEntiteAudit,
  lienJournal,
  lireTypeAudit,
  nombreFiltresActifs,
  plageJournal,
  type EtatJournal,
  type PeriodeJournal,
} from "@/lib/audit";
import { cn } from "@/lib/cn";
import { ROLE_COURT } from "@/lib/comptes";
import { formatCompte, formatDateLongue, formatDateTitre, formatPlageJours } from "@/lib/format";
import { estJourIso } from "@/lib/horloge";
import { normaliserNom } from "@/lib/patients";
import { useEnLigne } from "@/lib/query/en-ligne";
import { requetes } from "@/lib/query/requetes";
import { TYPES_AUDIT, type AuditEntry, type Compte } from "@/lib/types";
import { PANNEAU, BandeauHorsLigne, ErreurChargement, useSignalerEchecActualisation } from "../../_accueil/communs";
import { Pagination } from "../../patients/ListePatients";

/*
 * Journal d'audit, Admin, lecture seule (J-Mobile, J-Bureau, BL-Journal). État dans l'URL (`lib/audit.ts`) :
 * `?utilisateur=&type=&periode=&du=&au=&page=&entree=`.
 * Mobile (< 1024 px) : puces de période, bouton « Filtres » (utilisateur, type, période personnalisée) dans un
 * `Dialog` qui monte du bas, lignes en cartes groupées par jour ; le détail remplace la liste.
 * Ordinateur : barre de filtres, lignes en colonnes groupées par jour, détail (avant / après) à droite.
 * Aucune action d'écriture : le journal est en ajout seul.
 */

type Filtres = Pick<EtatJournal, "utilisateur" | "type" | "periode" | "du" | "au">;

const filtresDe = ({ utilisateur, type, periode, du, au }: EtatJournal): Filtres => ({ utilisateur, type, periode, du, au });

/** Grille des lignes `AuditRow disposition="colonnes"` (même gabarit que le kit), pour la ligne d'en-têtes. */
const GRILLE_COLONNES = "grid grid-cols-[56px_34px_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.3fr)] gap-3 px-3.5";

/** « du 1er au 7 décembre 2026 », ou « le lundi 7 décembre 2026 » pour un seul jour. */
function textePlage(du: string, au: string): string {
  return du === au ? `le ${formatDateLongue(du)}` : formatPlageJours(du, au);
}

const majusculeInitiale = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);

/** « Yapi Adjoua · Secrétaire », comptes triés par nom (sans « Dr »), désactivés compris (ils ont un historique). */
function optionsUtilisateurs(comptes: readonly Compte[] | undefined) {
  const cle = (c: Compte) => normaliserNom(c.nomComplet.replace(/^Dr\.?\s+/i, ""));
  return [...(comptes ?? [])]
    .sort((a, b) => cle(a).localeCompare(cle(b)))
    .map((c) => ({ id: c.id, libelle: `${c.nomComplet} · ${ROLE_COURT[c.role]}${c.actif ? "" : " (désactivé)"}` }));
}

/** Champs de filtre, communs à la barre (ordinateur) et au `Dialog` (mobile). */
function ChampsFiltres({
  valeur,
  onChange,
  comptes,
  aujourdhui,
  periodeEnPuces,
  className,
}: {
  valeur: Filtres;
  onChange: (partiel: Partial<Filtres>) => void;
  comptes: readonly Compte[] | undefined;
  aujourdhui: string;
  periodeEnPuces: boolean;
  className?: string;
}) {
  const options = optionsUtilisateurs(comptes);
  const inconnu = valeur.utilisateur && !options.some((o) => o.id === valeur.utilisateur);
  const plage = plageJournal(valeur, aujourdhui);

  function choisirPeriode(periode: PeriodeJournal) {
    // La période personnalisée part de la plage affichée : elle est valide tout de suite.
    onChange(periode === "perso" ? { periode, ...plage } : { periode, du: null, au: null });
  }

  return (
    <div className={className}>
      <Field label="Utilisateur">
        <Select value={valeur.utilisateur ?? ""} onChange={(e) => onChange({ utilisateur: e.target.value || null })}>
          <option value="">Tous les utilisateurs</option>
          {inconnu && <option value={valeur.utilisateur ?? ""}>Compte {valeur.utilisateur}</option>}
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.libelle}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Type d’action">
        <Select value={valeur.type ?? ""} onChange={(e) => onChange({ type: lireTypeAudit(e.target.value) })}>
          <option value="">Tous les types ({TYPES_AUDIT.length})</option>
          {TYPES_AUDIT.map((t) => (
            <option key={t} value={t}>
              {t === "ConnexionRefusee" ? "Échec (connexion refusée)" : TYPE_AUDIT_META[t].label}
            </option>
          ))}
        </Select>
      </Field>
      {periodeEnPuces ? (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-corps font-semibold text-encre">Période</legend>
          <div className="flex flex-wrap gap-2">
            {PERIODES_JOURNAL.map((p) => (
              <Chip key={p} pressed={valeur.periode === p} onClick={() => choisirPeriode(p)}>
                {PERIODE_JOURNAL_LIBELLES[p]}
              </Chip>
            ))}
          </div>
          <p className="text-detail text-texte-2">{majusculeInitiale(textePlage(plage.du, plage.au))}</p>
        </fieldset>
      ) : (
        <Field label="Période">
          <Select value={valeur.periode} onChange={(e) => choisirPeriode(e.target.value as PeriodeJournal)}>
            {PERIODES_JOURNAL.map((p) => (
              <option key={p} value={p}>
                {PERIODE_JOURNAL_LIBELLES[p]}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {valeur.periode === "perso" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Du">
            <Input type="date" value={valeur.du ?? ""} max={aujourdhui} onChange={(e) => estJourIso(e.target.value) && onChange({ du: e.target.value })} />
          </Field>
          <Field label="Au">
            <Input type="date" value={valeur.au ?? ""} max={aujourdhui} onChange={(e) => estJourIso(e.target.value) && onChange({ au: e.target.value })} />
          </Field>
        </div>
      )}
    </div>
  );
}

/** Détail d'une entrée : avant / après, lien vers l'élément ; plein écran sur mobile, panneau sur ordinateur. */
function DetailEntree({ id, lienRetour, disposition }: { id: string; lienRetour: string; disposition: "ecran" | "panneau" }) {
  const detail = useQuery(requetes.entreeAudit(id));
  const ecran = disposition === "ecran";

  let contenu;
  if (detail.data) {
    const lien = lienEntiteAudit(detail.data.entite);
    contenu = (
      <>
        <AuditDiff entry={detail.data} />
        {lien && (
          <Link href={lien.href} className="inline-flex min-h-11 items-center gap-1 self-start font-bold text-action underline-offset-4 hover:underline">
            {lien.libelle}
            <Icon name="chevronRight" size={18} />
          </Link>
        )}
      </>
    );
  } else if (detail.error instanceof ApiError && detail.error.status === 404) {
    contenu = (
      <EmptyState
        title="Entrée introuvable"
        description="Cette entrée n’existe pas dans le journal."
        action={
          <Link href={lienRetour} scroll={false} className={buttonClasses({ variant: "secondaire" })}>
            Revenir au journal
          </Link>
        }
      />
    );
  } else if (detail.isError) {
    contenu = <ErreurChargement titre="Impossible de charger l’entrée" prefixe="AUD" erreur={detail.error} enCours={detail.isFetching} onReessayer={() => void detail.refetch()} />;
  } else {
    contenu = <SkeletonList rows={4} label="Chargement de l’entrée…" />;
  }

  return (
    <aside aria-label="Détail de l’entrée" className={cn("flex flex-col gap-4", ecran ? "px-4 pb-8 pt-6" : cn(PANNEAU, "lg:sticky lg:top-8"))}>
      {ecran ? (
        <Link href={lienRetour} className="inline-flex min-h-11 items-center gap-1 self-start font-bold text-action">
          <Icon name="chevronLeft" size={20} />
          Journal
        </Link>
      ) : (
        <Link href={lienRetour} scroll={false} aria-label="Fermer le détail" className={buttonClasses({ variant: "fantome", size: "sm", className: "w-11 self-end px-0" })}>
          <Icon name="close" />
        </Link>
      )}
      {contenu}
    </aside>
  );
}

export function EcranJournal({ etat }: { etat: EtatJournal }) {
  const router = useRouter();
  const aujourdhui = useAujourdhui();
  const enLigne = useEnLigne();
  const [brouillon, setBrouillon] = useState<Filtres | null>(null);

  const filtre = filtreDeJournal(etat, aujourdhui);
  const liste = useQuery(requetes.journal({ ...filtre, page: etat.page, taille: TAILLE_PAGE_JOURNAL }));
  const comptes = useQuery(requetes.comptes());
  useSignalerEchecActualisation(liste);

  const page = liste.data;
  const actifs = nombreFiltresActifs(etat);
  const estompe = (!enLigne || liste.isPlaceholderData) && "opacity-60";
  const lienSansDetail = lienJournal({ ...etat, entree: null });
  const plage = textePlage(filtre.du ?? aujourdhui, filtre.au ?? aujourdhui);

  /** Nouveau filtre : retour à la page 1, détail ouvert conservé. */
  const appliquer = (partiel: Partial<Filtres>) => router.replace(lienJournal({ ...etat, ...partiel, page: 1 }), { scroll: false });
  const effacer = lienJournal({ entree: etat.entree });

  const bandeau = !enLigne && <BandeauHorsLigne misAJour={liste.dataUpdatedAt} sansDonnees="Le journal s’affichera au retour du réseau." />;

  function contenuListe(disposition: "carte" | "colonnes") {
    if (liste.isError && !page) {
      return (
        <div className={PANNEAU}>
          <ErreurChargement titre="Impossible de charger le journal" prefixe="AUD" erreur={liste.error} enCours={liste.isFetching} onReessayer={() => void liste.refetch()} />
        </div>
      );
    }
    if (!page) return <SkeletonList rows={6} label="Chargement du journal…" />;
    if (page.total === 0) {
      return (
        <EmptyState
          title={actifs > 0 ? "Aucune action pour ces filtres" : "Aucune action ces 7 derniers jours"}
          description="Élargissez la période ou retirez un filtre."
          action={
            <Link
              href={actifs > 0 ? effacer : lienJournal({ periode: "30j", entree: etat.entree })}
              scroll={false}
              className={buttonClasses({ variant: "contour" })}
            >
              {actifs > 0 ? "Effacer les filtres" : "Voir les 30 derniers jours"}
            </Link>
          }
        />
      );
    }
    if (page.items.length === 0) {
      return (
        <EmptyState
          title="Cette page est vide"
          description="Le journal compte moins de pages pour ces filtres."
          action={
            <Link href={lienJournal({ ...etat, page: 1 })} scroll={false} className={buttonClasses({ variant: "secondaire" })}>
              Revenir à la première page
            </Link>
          }
        />
      );
    }

    const groupes = grouperParJour(page.items);
    const ligne = (e: AuditEntry) => (
      <li key={e.id}>
        <AuditRow entry={e} disposition={disposition} href={lienJournal({ ...etat, entree: e.id })} selected={disposition === "colonnes" && e.id === etat.entree} />
      </li>
    );
    return (
      <div className={cn("flex flex-col gap-2", estompe)}>
        {disposition === "colonnes" ? (
          <div>
            <div className="flex flex-col gap-1">
              <div aria-hidden="true" className={cn(GRILLE_COLONNES, "pb-1 text-detail font-bold uppercase tracking-wider text-texte-2")}>
                <span>Heure</span>
                <span />
                <span>Par</span>
                <span>Action</span>
                <span>Élément</span>
              </div>
              {groupes.map((g) => (
                <section key={g.jour} aria-label={formatDateTitre(g.jour)} className="flex flex-col">
                  <h2 className="px-3.5 pb-1 pt-3 text-detail font-bold text-texte-2">{formatDateTitre(g.jour)}</h2>
                  <ul className="flex flex-col">{g.entrees.map(ligne)}</ul>
                </section>
              ))}
            </div>
          </div>
        ) : (
          groupes.map((g) => (
            <section key={g.jour} aria-label={formatDateTitre(g.jour)} className="flex flex-col gap-2">
              <h2 className="pt-2 text-detail font-bold text-texte-2">{formatDateTitre(g.jour)}</h2>
              <ul className="flex flex-col gap-2">{g.entrees.map(ligne)}</ul>
            </section>
          ))
        )}
        <Pagination page={page.page} taillePage={page.taillePage} total={page.total} lienPage={(p) => lienJournal({ ...etat, page: p, entree: null })} />
      </div>
    );
  }

  const compteur = page ? formatCompte(page.total, "action") : null;
  const resume = [
    etat.utilisateur && optionsUtilisateurs(comptes.data).find((o) => o.id === etat.utilisateur)?.libelle.split(" · ")[0],
    etat.type && TYPE_AUDIT_META[etat.type].label,
  ].filter(Boolean);

  return (
    <main className="flex flex-col">
      {/* Mobile (J-Mobile). */}
      <div className="lg:hidden">
        {etat.entree ? (
          <div className={cn(!enLigne && "opacity-60")}>
            <DetailEntree key={etat.entree} id={etat.entree} lienRetour={lienSansDetail} disposition="ecran" />
          </div>
        ) : (
          <div className="flex flex-col gap-3 px-4 pb-8 pt-6">
            <header className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="font-titre text-titre-ecran font-extrabold">Journal d’audit</h1>
                <p role="status" className="min-h-[1.5em] text-detail text-texte-2">
                  Qui a fait quoi, quand, et sur quel élément{compteur && ` · ${compteur}`}
                </p>
              </div>
              <Button variant="secondaire" aria-label={actifs > 0 ? `Filtres (${actifs} actifs)` : "Filtres"} className="relative w-12 shrink-0 px-0" onClick={() => setBrouillon(filtresDe(etat))}>
                <Icon name="filter" size={24} strokeWidth={2.2} />
                {actifs > 0 && (
                  <span aria-hidden="true" className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-action text-mini font-bold text-sur-action">
                    {actifs}
                  </span>
                )}
              </Button>
            </header>
            <div role="group" aria-label="Période" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
              {PERIODES_JOURNAL.filter((p) => p !== "perso").map((p) => (
                <Chip key={p} pressed={etat.periode === p} onClick={() => appliquer({ periode: p, du: null, au: null })}>
                  {PERIODE_JOURNAL_LIBELLES[p]}
                </Chip>
              ))}
              {etat.periode === "perso" && (
                <Chip pressed onClick={() => setBrouillon(filtresDe(etat))}>
                  {majusculeInitiale(plage)}
                </Chip>
              )}
            </div>
            {resume.length > 0 && (
              <p className="flex flex-wrap items-center gap-x-3 text-detail text-texte-2">
                <span>
                  Filtres : <strong className="text-encre">{resume.join(" · ")}</strong>
                </span>
                <Link href={effacer} scroll={false} className="inline-flex min-h-11 items-center font-bold text-action">
                  Effacer les filtres
                </Link>
              </p>
            )}
            {bandeau}
            <section aria-label="Actions du journal">{contenuListe("carte")}</section>
          </div>
        )}
        <Dialog
          open={brouillon !== null}
          onClose={() => setBrouillon(null)}
          title="Filtrer le journal"
          footer={
            <>
              <Button variant="contour" size="lg" fullWidth onClick={() => setBrouillon(filtresDe(ETAT_JOURNAL_DEFAUT))}>
                Réinitialiser
              </Button>
              <Button
                size="lg"
                fullWidth
                onClick={() => {
                  if (brouillon) appliquer(brouillon);
                  setBrouillon(null);
                }}
              >
                Afficher
              </Button>
            </>
          }
        >
          {brouillon && (
            <ChampsFiltres
              valeur={brouillon}
              onChange={(partiel) => setBrouillon((b) => (b ? { ...b, ...partiel } : b))}
              comptes={comptes.data}
              aujourdhui={aujourdhui}
              periodeEnPuces
              className="flex flex-col gap-5"
            />
          )}
        </Dialog>
      </div>

      {/* Ordinateur (J-Bureau, BL-Journal). */}
      <div className="mx-auto hidden w-full max-w-[1400px] flex-col gap-5 px-10 pb-10 pt-8 lg:flex">
        {bandeau}
        <header className="min-w-0">
          <h1 className="font-titre text-titre-page font-extrabold">Journal d’audit</h1>
          <p role="status" className="min-h-[1.5em] text-corps text-texte-2">
            {compteur && `${compteur} ${plage} · `}réservé à l’administrateur
          </p>
        </header>
        <div className="flex flex-wrap items-end gap-4 rounded-carte bg-surface p-4 shadow-[inset_0_0_0_1px_var(--filet)]">
          <ChampsFiltres
            valeur={filtresDe(etat)}
            onChange={appliquer}
            comptes={comptes.data}
            aujourdhui={aujourdhui}
            periodeEnPuces={false}
            className="grid flex-1 grid-cols-[repeat(auto-fit,minmax(200px,1fr))] items-end gap-4"
          />
          {actifs > 0 && (
            <Link href={effacer} scroll={false} className={buttonClasses({ variant: "fantome" })}>
              Effacer les filtres
            </Link>
          )}
        </div>
        <div className="flex flex-wrap items-start gap-6">
          {/* Liste étroite (détail ouvert à 1280 px) : cartes ; à partir de 672 px de liste : colonnes (J-Bureau). */}
          <section aria-label="Actions du journal" className="@container min-w-0 flex-[999_1_520px]">
            <div className="@2xl:hidden">{contenuListe("carte")}</div>
            <div className="hidden @2xl:block">{contenuListe("colonnes")}</div>
          </section>
          {etat.entree && (
            <div className={cn("min-w-0 flex-[1_1_380px]", !enLigne && "opacity-60")}>
              <DetailEntree key={etat.entree} id={etat.entree} lienRetour={lienSansDetail} disposition="panneau" />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

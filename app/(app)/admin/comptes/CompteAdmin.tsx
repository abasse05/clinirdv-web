"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons/Icon";
import { useAujourdhui } from "@/components/horloge/HorlogeProvider";
import { useSession } from "@/components/session/SessionProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Input, Select } from "@/components/ui/Input";
import { RadioCards } from "@/components/ui/RadioCards";
import { ErrorState, Notice } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { ApiError, messageErreur } from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  DUREE_MOT_DE_PASSE_TEMPORAIRE_HEURES,
  EMAIL_MAX,
  NOM_COMPLET_MAX,
  ROLE_COURT,
  ROLE_DESCRIPTIONS,
  fichesRattachables,
  lienComptes,
  refusProtectionCompte,
  validerCompte,
  MESSAGES_PROTECTION,
  type ChampCompte,
  type ErreursCompte,
} from "@/lib/comptes";
import { formatDerniereConnexion, formatDesactivation, nomMedecin } from "@/lib/format";
import { lienMedecins } from "@/lib/medecins";
import { useEnLigne } from "@/lib/query/en-ligne";
import { useCreerCompte, useModifierCompte, useReinitialiserMotDePasse } from "@/lib/query/mutations";
import { ROLES, type Compte, type Medecin, type Role } from "@/lib/types";
import { PastilleStatut } from "../_gestion/communs";

/*
 * Compte utilisateur, Admin (G-Mobile 04 à 06, G-Bureau-Comptes, BL-GComptes).
 * - `PanneauCompte` : identité, mot de passe temporaire (affiché une seule fois), actions — réinitialiser le mot de
 *   passe, changer de rôle ou rattacher une fiche médecin, désactiver ou réactiver. Jamais de suppression.
 * - `FormulaireCompte` : création (nom, e-mail, rôle, fiche médecin pour le rôle Médecin).
 * Le mot de passe temporaire vit dans l'état de l'écran (`EcranComptes`) : jamais dans l'URL ni le cache.
 * Les protections (soi-même, dernier Admin) sont rappelées à l'écran et vérifiées par le serveur (409 `compte-protege`).
 */

export type MotDePasseAffiche = { compteId: string; motDePasse: string; creation: boolean };

/** Message d'une action refusée ; un conflit de version recharge la liste (le compte a changé ailleurs). */
function messageAction(erreur: unknown, recharger: () => void): string {
  if (erreur instanceof ApiError) {
    if (erreur.compteProtege) {
      const raison = erreur.problem.raison;
      return erreur.problem.detail ?? (raison && raison in MESSAGES_PROTECTION ? MESSAGES_PROTECTION[raison as keyof typeof MESSAGES_PROTECTION] : messageErreur(erreur));
    }
    if (erreur.versionPerimee) {
      recharger();
      return "Ce compte vient d’être modifié sur un autre poste. Vérifiez sa situation à jour, puis recommencez.";
    }
    const parChamp = erreur.problem.errors && Object.values(erreur.problem.errors)[0]?.[0];
    if (erreur.status === 400 && parChamp) return parChamp;
  }
  return messageErreur(erreur);
}

/** Bloc « Mot de passe temporaire » (G-Mobile 06) : affiché une seule fois, avec « Copier ». */
function BlocMotDePasse({ affiche, onOublier }: { affiche: MotDePasseAffiche; onOublier: () => void }) {
  const { show } = useToast();
  const [copie, setCopie] = useState(false);
  async function copier() {
    try {
      await navigator.clipboard.writeText(affiche.motDePasse);
      setCopie(true);
      show({ kind: "succes", message: "Mot de passe copié." });
    } catch {
      show({ kind: "erreur", message: "Copie impossible : sélectionnez le mot de passe et copiez-le à la main." });
    }
  }
  return (
    <section aria-labelledby="titre-mdp-temporaire" className="flex flex-col gap-3 rounded-carte bg-succes-pale p-4 text-encre">
      <p id="titre-mdp-temporaire" className="flex items-center gap-2 font-bold">
        <Icon name="check" size={18} strokeWidth={2.4} />
        {affiche.creation ? "Compte créé" : "Mot de passe réinitialisé"}
      </p>
      <p className="text-detail text-texte-2">
        Transmettez ce mot de passe temporaire en main propre. Il ne sera plus affiché, expire dans {DUREE_MOT_DE_PASSE_TEMPORAIRE_HEURES} h et devra
        être changé à la première connexion.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-champ bg-surface py-2 pl-4 pr-2">
        <output className="select-all break-all font-titre text-titre-section font-bold tracking-widest">{affiche.motDePasse}</output>
        <Button variant="structure" size="sm" onClick={() => void copier()}>
          {copie && <Icon name="check" size={18} />}
          {copie ? "Copié" : "Copier"}
        </Button>
      </div>
      <Button variant="secondaire" size="sm" className="self-start" onClick={onOublier}>
        C’est noté, masquer
      </Button>
    </section>
  );
}

function DialogRole({
  compte,
  medecins,
  role: roleInitial,
  onClose,
  onConfirmer,
  enCours,
  erreur,
}: {
  compte: Compte;
  medecins: Medecin[];
  role: Role;
  onClose: () => void;
  onConfirmer: (role: Role, medecinId: string | null) => void;
  enCours: boolean;
  erreur: string | null;
}) {
  const [role, setRole] = useState<Role>(roleInitial);
  const [medecinId, setMedecinId] = useState<string>(compte.medecinId ?? "");
  const fiches = fichesRattachables(medecins, compte.id);
  const inchange = role === compte.role && (role !== "Medecin" || medecinId === (compte.medecinId ?? ""));
  const incomplet = role === "Medecin" && !medecinId;
  return (
    <Dialog
      open
      onClose={onClose}
      title="Rôle du compte"
      description="Le rôle décide de ce que le compte voit et peut faire. Un changement ferme les sessions ouvertes de ce compte."
      footer={
        <>
          <Button variant="secondaire" onClick={onClose}>
            Annuler
          </Button>
          <Button loading={enCours} loadingLabel="Enregistrement…" disabled={inchange || incomplet} onClick={() => onConfirmer(role, role === "Medecin" ? medecinId : null)}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <RadioCards
          legend="Rôle"
          hideLegend
          options={ROLES.map((r) => ({ value: r, label: ROLE_COURT[r], description: ROLE_DESCRIPTIONS[r] }))}
          value={role}
          onValueChange={setRole}
        />
        {role === "Medecin" && (
          <Field label="Fiche médecin rattachée" hint={fiches.length ? "Le compte verra l’agenda et les patients de cette fiche." : undefined}>
            <Select value={medecinId} onChange={(e) => setMedecinId(e.target.value)}>
              <option value="">{fiches.length ? "Choisir une fiche…" : "Aucune fiche sans compte"}</option>
              {fiches.map((m) => (
                <option key={m.id} value={m.id}>
                  {nomMedecin(m)} · {m.specialite}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div aria-live="assertive">{erreur && <Notice ton="erreur">{erreur}</Notice>}</div>
      </div>
    </Dialog>
  );
}

export function PanneauCompte({
  compte,
  comptes,
  medecins,
  disposition,
  lienRetour,
  motDePasse,
  onMotDePasse,
  onOublierMotDePasse,
  recharger,
}: {
  compte: Compte;
  comptes: Compte[];
  medecins: Medecin[];
  disposition: "ecran" | "panneau";
  lienRetour: string;
  motDePasse: MotDePasseAffiche | null;
  onMotDePasse: (affiche: MotDePasseAffiche) => void;
  onOublierMotDePasse: () => void;
  recharger: () => void;
}) {
  const session = useSession();
  const aujourdhui = useAujourdhui();
  const enLigne = useEnLigne();
  const { show } = useToast();
  const modifier = useModifierCompte();
  const reinitialiser = useReinitialiserMotDePasse();
  const [dialogue, setDialogue] = useState<"reinitialiser" | "role" | "rattacher" | "desactiver" | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const ecran = disposition === "ecran";
  const Titre = ecran ? "h1" : "h2";
  const soiMeme = compte.id === session.id;
  const fiche = compte.medecinId ? medecins.find((m) => m.id === compte.medecinId) : undefined;
  const refusDesactivation = refusProtectionCompte(session.id, compte, { type: "actif", actif: false }, comptes);
  const enCours = modifier.isPending || reinitialiser.isPending;

  const ouvrir = (d: typeof dialogue) => {
    setErreur(null);
    setDialogue(d);
  };
  const fermer = () => {
    setErreur(null);
    setDialogue(null);
  };

  async function changer(demande: { role: Role; medecinId: string | null } | { actif: boolean }, succes: string) {
    setErreur(null);
    try {
      await modifier.mutateAsync({ id: compte.id, version: compte.version, demande });
      setDialogue(null);
      show({ kind: "succes", message: succes });
    } catch (e) {
      if (e instanceof ApiError && e.sessionExpiree) return;
      const message = messageAction(e, recharger);
      if (dialogue) setErreur(message);
      else show({ kind: "erreur", message });
    }
  }

  async function reinitialiserMotDePasse() {
    setErreur(null);
    try {
      const r = await reinitialiser.mutateAsync({ id: compte.id, version: compte.version });
      setDialogue(null);
      onMotDePasse({ compteId: compte.id, motDePasse: r.motDePasseTemporaire, creation: false });
    } catch (e) {
      if (e instanceof ApiError && e.sessionExpiree) return;
      setErreur(messageAction(e, recharger));
    }
  }

  const cadre = ecran ? "" : "overflow-hidden rounded-panneau bg-surface shadow-[inset_0_0_0_1px_var(--filet)]";

  return (
    <article aria-labelledby={`titre-compte-${disposition}`} className={cn(cadre, "flex flex-col")}>
      <header className={cn("flex flex-col gap-3", ecran ? "px-4 pt-3" : "px-6 pt-5")}>
        <div className="flex items-center justify-between gap-3">
          {ecran ? (
            <Link href={lienRetour} className="-ml-1 inline-flex h-11 items-center gap-1 font-bold">
              <Icon name="chevronLeft" size={18} strokeWidth={2.2} />
              Comptes
            </Link>
          ) : (
            <span className="text-detail font-bold uppercase tracking-wider text-texte-2">Compte</span>
          )}
          {!ecran && (
            <Link
              href={lienRetour}
              scroll={false}
              aria-label="Fermer le compte"
              className="-mr-2 flex size-11 items-center justify-center rounded-xl text-texte-2 hover:bg-lin hover:text-encre"
            >
              <Icon name="close" size={18} strokeWidth={2.2} />
            </Link>
          )}
        </div>
        <div className="flex items-start gap-3.5">
          <Avatar nom={compte.nomComplet.replace(/^Dr\.?\s+/i, "")} size="lg" />
          <div className="min-w-0 flex-1">
            <Titre id={`titre-compte-${disposition}`} className="text-balance break-words font-titre text-titre-ecran font-extrabold">
              {compte.nomComplet}
            </Titre>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-corps text-texte-2">
              {ROLE_COURT[compte.role]}
              <PastilleStatut actif={compte.actif} inactif="Désactivé" />
              {soiMeme && <span className="rounded-full bg-lin px-2.5 py-0.5 text-detail font-bold text-encre">Vous</span>}
            </p>
            <p className="mt-1 break-all text-detail text-texte-2">{compte.email}</p>
          </div>
        </div>
      </header>

      <div className={cn("flex flex-col gap-5", ecran ? "px-4 pb-8 pt-4" : "px-6 pb-6 pt-4")}>
        {!enLigne && (
          <Notice ton="hors-ligne" titre="Hors connexion.">
            Les actions reprendront au retour du réseau.
          </Notice>
        )}
        {motDePasse && <BlocMotDePasse affiche={motDePasse} onOublier={onOublierMotDePasse} />}

        <dl className="grid grid-cols-[minmax(0,140px)_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-corps">
          <dt className="text-texte-2">Dernière connexion</dt>
          <dd>{formatDerniereConnexion(compte.derniereConnexion, aujourdhui)}</dd>
          {!compte.actif && compte.desactiveLe && (
            <>
              <dt className="text-texte-2">Statut</dt>
              <dd className="first-letter:uppercase">{formatDesactivation(compte.desactiveLe, aujourdhui)}</dd>
            </>
          )}
          {compte.doitChangerMotDePasse && (
            <>
              <dt className="text-texte-2">Mot de passe</dt>
              <dd>Temporaire, à changer à la prochaine connexion</dd>
            </>
          )}
          {compte.role === "Medecin" && (
            <>
              <dt className="text-texte-2">Fiche médecin</dt>
              <dd className="min-w-0">
                {fiche ? (
                  <Link href={lienMedecins({ medecin: fiche.id })} className="break-words font-semibold text-action underline underline-offset-2">
                    {nomMedecin(fiche)} · {fiche.specialite}
                  </Link>
                ) : (
                  <span className="font-semibold text-danger-texte">Aucune fiche rattachée</span>
                )}
              </dd>
            </>
          )}
        </dl>

        {soiMeme && (
          <Notice ton="info" titre="C’est votre compte.">
            Vous ne pouvez ni le désactiver, ni retirer votre rôle Admin, ni réinitialiser votre mot de passe ici : un autre compte Admin doit le faire.
          </Notice>
        )}

        <section aria-labelledby={`titre-actions-${disposition}`} className="flex flex-col gap-2">
          <h3 id={`titre-actions-${disposition}`} className="text-detail font-bold uppercase tracking-wider text-texte-2">
            Actions sur le compte
          </h3>
          {compte.actif ? (
            <>
              {compte.role === "Medecin" && !fiche && (
                <Button variant="principal" fullWidth disabled={!enLigne} onClick={() => ouvrir("rattacher")}>
                  <Icon name="stethoscope" size={18} />
                  Rattacher une fiche médecin
                </Button>
              )}
              <Button variant="contour" fullWidth disabled={!enLigne || soiMeme} onClick={() => ouvrir("reinitialiser")}>
                <Icon name="key" size={18} />
                Réinitialiser le mot de passe
                <span aria-hidden="true" className="flex-1" />
              </Button>
              <Button variant="contour" fullWidth disabled={!enLigne} onClick={() => ouvrir("role")}>
                <Icon name="user" size={18} />
                Changer de rôle
                <span aria-hidden="true" className="flex-1" />
              </Button>
              <Button variant="danger-contour" fullWidth disabled={!enLigne || !!refusDesactivation} onClick={() => ouvrir("desactiver")}>
                <Icon name="slash" size={18} />
                Désactiver le compte
                <span aria-hidden="true" className="flex-1" />
              </Button>
              {refusDesactivation && refusDesactivation !== "soi-meme-desactivation" && (
                <p className="text-detail text-texte-2">{MESSAGES_PROTECTION[refusDesactivation]}</p>
              )}
            </>
          ) : (
            <>
              <Button
                variant="principal"
                fullWidth
                disabled={!enLigne}
                loading={modifier.isPending}
                loadingLabel="Réactivation…"
                onClick={() => void changer({ actif: true }, `Compte de ${compte.nomComplet} réactivé.`)}
              >
                <Icon name="check" size={18} />
                Réactiver le compte
              </Button>
              <p className="text-detail text-texte-2">
                Le mot de passe actuel du compte redevient valable. Réinitialisez-le après la réactivation si besoin.
              </p>
            </>
          )}
          <p className="pt-1 text-detail text-texte-2">Un compte n’est jamais supprimé. Chaque action est inscrite au journal d’audit, sans aucun mot de passe.</p>
        </section>
      </div>

      {dialogue === "reinitialiser" && (
        <Dialog
          open
          onClose={fermer}
          title="Réinitialiser le mot de passe ?"
          description="Un mot de passe temporaire sera créé et affiché une seule fois. Les sessions ouvertes de ce compte seront fermées, et le nouveau mot de passe devra être changé à la prochaine connexion."
          footer={
            <>
              <Button variant="secondaire" onClick={fermer}>
                Annuler
              </Button>
              <Button loading={reinitialiser.isPending} loadingLabel="Réinitialisation…" onClick={() => void reinitialiserMotDePasse()}>
                Réinitialiser
              </Button>
            </>
          }
        >
          <div aria-live="assertive">{erreur && <Notice ton="erreur">{erreur}</Notice>}</div>
        </Dialog>
      )}
      {(dialogue === "role" || dialogue === "rattacher") && (
        <DialogRole
          compte={compte}
          medecins={medecins}
          role={dialogue === "rattacher" ? "Medecin" : compte.role}
          onClose={fermer}
          enCours={enCours}
          erreur={erreur}
          onConfirmer={(role, medecinId) =>
            void changer(
              { role, medecinId },
              role === compte.role ? `Fiche médecin rattachée au compte de ${compte.nomComplet}.` : `Rôle de ${compte.nomComplet} : ${ROLE_COURT[role]}.`,
            )
          }
        />
      )}
      {dialogue === "desactiver" && (
        <Dialog
          open
          onClose={fermer}
          title="Désactiver ce compte ?"
          description={<span className="break-words">{compte.nomComplet}</span>}
          footer={
            <>
              <Button variant="secondaire" onClick={fermer}>
                Garder actif
              </Button>
              <Button variant="danger" loading={modifier.isPending} loadingLabel="Désactivation…" onClick={() => void changer({ actif: false }, `Compte de ${compte.nomComplet} désactivé.`)}>
                Désactiver
              </Button>
            </>
          }
        >
          <ul className="mb-3 flex list-disc flex-col gap-1 pl-5 text-corps text-texte-2">
            <li>Plus aucune connexion possible, sur aucun appareil : les sessions ouvertes sont fermées.</li>
            <li>{compte.role === "Medecin" ? "La fiche médecin, ses rendez-vous et l’historique restent visibles." : "Les rendez-vous créés et l’historique restent visibles."}</li>
            <li>Rien n’est supprimé : le compte peut être réactivé à tout moment.</li>
          </ul>
          <div aria-live="assertive">{erreur && <Notice ton="erreur">{erreur}</Notice>}</div>
        </Dialog>
      )}
    </article>
  );
}

/** Compte introuvable dans la liste (lien périmé). */
export function CompteIntrouvable({ lienRetour }: { lienRetour: string }) {
  return (
    <ErrorState
      title="Compte introuvable"
      description="Ce compte n’existe pas ou n’est plus disponible."
      code="ERR-CPT-404"
      icon="key"
      action={
        <Link href={lienRetour} scroll={false} className={buttonClasses({ variant: "secondaire" })}>
          Retour aux comptes
        </Link>
      }
    />
  );
}

type SaisieCompte = { nomComplet: string; email: string; role: Role | null; medecinId: string };

/** Création d'un compte (G-Mobile 04, BL-GComptes « Nouveau compte »). */
export function FormulaireCompte({
  medecins,
  medecinInitial,
  disposition,
  lienRetour,
  onCree,
}: {
  medecins: Medecin[];
  medecinInitial: string | null;
  disposition: "ecran" | "panneau";
  lienRetour: string;
  onCree: (affiche: MotDePasseAffiche) => void;
}) {
  const router = useRouter();
  const enLigne = useEnLigne();
  const { show } = useToast();
  const creer = useCreerCompte();
  const fiches = fichesRattachables(medecins);
  const ficheInitiale = medecinInitial ? fiches.find((m) => m.id === medecinInitial) : undefined;
  const [saisie, setSaisie] = useState<SaisieCompte>(() => ({
    nomComplet: ficheInitiale ? nomMedecin(ficheInitiale) : "",
    email: "",
    role: ficheInitiale ? "Medecin" : null,
    medecinId: ficheInitiale?.id ?? "",
  }));
  const [vus, setVus] = useState<ReadonlySet<ChampCompte>>(new Set());
  const [essaye, setEssaye] = useState(false);
  const [erreursServeur, setErreursServeur] = useState<ErreursCompte>({});
  const formulaire = useRef<HTMLFormElement>(null);

  const ecran = disposition === "ecran";
  const Titre = ecran ? "h1" : "h2";
  const v = validerCompte({ ...saisie, medecinId: saisie.role === "Medecin" ? saisie.medecinId : null });
  const erreurs: ErreursCompte = v.ok ? {} : v.erreurs;
  const affichees: ErreursCompte = { ...erreursServeur };
  for (const champ of ["nomComplet", "email", "role", "medecinId"] as const) {
    if (erreurs[champ] && (essaye || vus.has(champ))) affichees[champ] = erreurs[champ];
  }

  const changer = <K extends keyof SaisieCompte>(champ: K, valeur: SaisieCompte[K]) => {
    setSaisie((s) => {
      const suivante = { ...s, [champ]: valeur };
      // Choisir une fiche propose son nom si le champ est vide.
      if (champ === "medecinId" && !s.nomComplet.trim()) {
        const m = fiches.find((f) => f.id === valeur);
        if (m) suivante.nomComplet = nomMedecin(m);
      }
      return suivante;
    });
    setErreursServeur((e) => (champ in e ? Object.fromEntries(Object.entries(e).filter(([c]) => c !== champ)) : e));
  };
  const quitter = (champ: ChampCompte) => setVus((s) => new Set(s).add(champ));

  async function enregistrer() {
    setEssaye(true);
    if (!v.ok) {
      requestAnimationFrame(() => formulaire.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalide] input')?.focus());
      return;
    }
    try {
      const r = await creer.mutateAsync(v.donnees);
      onCree({ compteId: r.compte.id, motDePasse: r.motDePasseTemporaire, creation: true });
      router.push(lienComptes({ compte: r.compte.id }), { scroll: false });
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.sessionExpiree) return;
        if ((e.status === 400 || e.status === 409) && e.problem.errors) {
          const parChamp: ErreursCompte = {};
          for (const champ of ["nomComplet", "email", "role", "medecinId"] as const) {
            const message = e.problem.errors[champ]?.[0];
            if (message) parChamp[champ] = message;
          }
          setErreursServeur(parChamp);
          return;
        }
      }
      show({
        kind: "erreur",
        message: (
          <>
            <strong>Échec de la création.</strong> {messageErreur(e)}
          </>
        ),
        action: { label: "Réessayer", onAction: () => void enregistrer() },
      });
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!creer.isPending) void enregistrer();
  };

  const cadre = ecran ? "" : "overflow-hidden rounded-panneau bg-surface shadow-[inset_0_0_0_1px_var(--filet)]";

  return (
    <article aria-labelledby={`titre-nouveau-compte-${disposition}`} className={cn(cadre, "flex flex-col")}>
      <header className={cn(ecran ? "grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 pt-3" : "flex items-center justify-between gap-3 px-6 pt-5")}>
        {ecran && (
          <Link href={lienRetour} className="inline-flex h-11 items-center justify-self-start font-bold text-action">
            Annuler
          </Link>
        )}
        <Titre id={`titre-nouveau-compte-${disposition}`} className={cn("font-titre font-bold", ecran ? "text-center text-titre-carte" : "text-titre-section")}>
          Nouveau compte
        </Titre>
        {!ecran && (
          <Link href={lienRetour} scroll={false} aria-label="Fermer sans créer" className="-mr-2 flex size-11 items-center justify-center rounded-xl text-texte-2 hover:bg-lin">
            <Icon name="close" size={18} strokeWidth={2.2} />
          </Link>
        )}
      </header>

      <form ref={formulaire} noValidate onSubmit={onSubmit} className={cn("flex flex-col gap-4", ecran ? "px-4 pb-8 pt-5" : "px-6 pb-6 pt-4")}>
        {!enLigne && (
          <Notice ton="hors-ligne" titre="Hors connexion.">
            Votre saisie est conservée ; vous pourrez créer le compte au retour du réseau.
          </Notice>
        )}
        <Field label="Nom et prénoms" error={affichees.nomComplet}>
          <Input
            value={saisie.nomComplet}
            onChange={(e) => changer("nomComplet", e.target.value)}
            onBlur={() => quitter("nomComplet")}
            autoComplete="off"
            autoCapitalize="words"
            maxLength={NOM_COMPLET_MAX}
          />
        </Field>
        <Field label="Adresse e-mail" hint="Sert d’identifiant de connexion ; une seule fois par compte, majuscules comprises." error={affichees.email}>
          <Input
            type="email"
            value={saisie.email}
            onChange={(e) => changer("email", e.target.value)}
            onBlur={() => quitter("email")}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            inputMode="email"
            maxLength={EMAIL_MAX}
            placeholder="prenom.nom@lespalmiers.ci"
          />
        </Field>
        <div data-invalide={affichees.role ? "" : undefined}>
          <RadioCards
            legend="Rôle"
            options={ROLES.map((r) => ({ value: r, label: ROLE_COURT[r], description: ROLE_DESCRIPTIONS[r] }))}
            value={saisie.role}
            onValueChange={(r) => {
              changer("role", r);
              quitter("role");
            }}
          />
          {affichees.role && (
            <p className="mt-1.5 flex items-start gap-1.5 text-detail text-danger">
              <Icon name="alert" size={16} strokeWidth={2.2} className="mt-px" />
              {affichees.role}
            </p>
          )}
        </div>
        {saisie.role === "Medecin" && (
          <Field
            label="Fiche médecin rattachée"
            hint={fiches.length ? "Le compte verra l’agenda et les patients de cette fiche." : "Toutes les fiches ont déjà un compte : créez d’abord la fiche du médecin."}
            error={affichees.medecinId}
          >
            <Select value={saisie.medecinId} onChange={(e) => changer("medecinId", e.target.value)} onBlur={() => quitter("medecinId")}>
              <option value="">{fiches.length ? "Choisir une fiche…" : "Aucune fiche sans compte"}</option>
              {fiches.map((m) => (
                <option key={m.id} value={m.id}>
                  {nomMedecin(m)} · {m.specialite}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {saisie.role === "Medecin" && !fiches.length && (
          <Link href={lienMedecins({ nouveau: true })} className={cn(buttonClasses({ variant: "secondaire" }), "self-start")}>
            Créer une fiche médecin
          </Link>
        )}
        <Notice ton="info" icon="key">
          Un mot de passe temporaire sera créé et affiché une seule fois. Il devra être changé à la première connexion.
        </Notice>
        <div className={cn("flex flex-col gap-3", !ecran && "sm:flex-row sm:justify-end")}>
          {!ecran && (
            <Link href={lienRetour} scroll={false} className={buttonClasses({ variant: "secondaire" })}>
              Annuler
            </Link>
          )}
          <Button type="submit" size="lg" fullWidth={ecran} loading={creer.isPending} loadingLabel="Création…" disabled={!enLigne}>
            Créer le compte
          </Button>
        </div>
      </form>
    </article>
  );
}

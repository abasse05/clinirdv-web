"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { Icon } from "@/components/icons/Icon";
import { useDeconnexion, useSession } from "@/components/session/SessionProvider";
import { useTheme } from "@/components/theme/ThemeProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { PasswordInput } from "@/components/ui/Input";
import { RadioCards, type RadioCardOption } from "@/components/ui/RadioCards";
import { Notice, Skeleton } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { ApiError, messageErreur } from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  MOT_DE_PASSE_MAX,
  REGLE_DIFFERENT_ACTUEL,
  erreurMotDePasse,
  erreurMotDePasseActuel,
  reglesMotDePasse,
} from "@/lib/mot-de-passe";
import { useEnLigne } from "@/lib/query/en-ligne";
import { requetes } from "@/lib/query/requetes";
import { changerMotDePasse } from "@/lib/services/auth";
import { ROLE_LIBELLES, THEMES, type Theme } from "@/lib/types";
import { ReglesMotDePasse } from "../../_mot-de-passe/ReglesMotDePasse";
import { PANNEAU, BandeauHorsLigne } from "../_accueil/communs";

/*
 * Compte de l'utilisateur connecté, trois rôles (C-Bleu-Mobile 01 « Apparence », E-Etats pour les règles du
 * mot de passe). Une seule page : informations, apparence (thème), mot de passe, déconnexion — seul bouton de
 * déconnexion sur mobile (la barre latérale a le sien sur ordinateur). Accès : onglet « Compte » (Secrétaire,
 * Médecin), initiales de l'en-tête des tableaux de bord, carte profil de la barre latérale.
 */

const LIBELLE_MAJUSCULES = "text-detail font-bold uppercase tracking-wider text-texte-2";

const THEMES_PRESENTATION: Record<Theme, { label: string; description: string }> = {
  terracotta: { label: "Terracotta", description: "Chaleureux, par défaut" },
  bleu: { label: "Bleu médical", description: "Sobre et clinique" },
};

/**
 * Aperçu d'un thème : le logo et cinq pastilles de sa palette. Le conteneur porte `data-theme`, donc les
 * jetons (`bg-structure`, `bg-action`…) y prennent les valeurs de ce thème, quel que soit le thème actif.
 */
const PASTILLES = ["bg-structure", "bg-action", "bg-accent", "bg-accent-pale", "bg-fond"] as const;

function optionTheme(theme: Theme): RadioCardOption<Theme> {
  const { label, description } = THEMES_PRESENTATION[theme];
  return {
    value: theme,
    label,
    leading: (
      <span aria-hidden="true" data-theme={theme} className="flex shrink-0 self-start">
        <LogoMark size={40} />
      </span>
    ),
    description: (
      <>
        {description}
        <span aria-hidden="true" data-theme={theme} className="mt-2 flex gap-1.5">
          {PASTILLES.map((p) => (
            <span key={p} className={cn("size-[22px] rounded-lg ring-1 ring-texte-3/40 ring-inset", p)} />
          ))}
        </span>
      </>
    ),
  };
}

function Informations() {
  const session = useSession();
  const compte = useQuery(requetes.monCompte());
  return (
    <section aria-labelledby="compte-infos" className={cn(PANNEAU, "flex flex-col gap-4")}>
      <h2 id="compte-infos" className="sr-only">
        Informations du compte
      </h2>
      <div className="flex items-center gap-3.5">
        <Avatar nom={session.nomComplet} variante="profil" />
        <div className="min-w-0">
          <p className="break-words font-titre text-titre-section font-extrabold text-balance">{session.nomComplet}</p>
          <p className="text-detail text-texte-2">{ROLE_LIBELLES[session.role]}</p>
        </div>
      </div>
      <dl className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-3 gap-y-2 text-corps">
        <dt className="text-texte-2">E-mail</dt>
        <dd className="m-0 min-w-0 break-all">
          {compte.data ? (
            compte.data.email
          ) : compte.isError ? (
            <span className="flex flex-wrap items-center gap-x-3 text-texte-2">
              {messageErreur(compte.error)}
              <Button variant="fantome" size="sm" loading={compte.isFetching} loadingLabel="Nouvel essai…" onClick={() => void compte.refetch()}>
                Réessayer
              </Button>
            </span>
          ) : (
            <Skeleton className="mt-1 h-4 w-48" />
          )}
        </dd>
        <dt className="text-texte-2">Rôle</dt>
        <dd className="m-0">{ROLE_LIBELLES[session.role]}</dd>
      </dl>
    </section>
  );
}

function Apparence() {
  const { theme, setTheme } = useTheme();
  return (
    <section aria-labelledby="compte-apparence" className="flex flex-col gap-3">
      <h2 id="compte-apparence" className="font-titre text-titre-section font-extrabold">
        Apparence
      </h2>
      <p aria-hidden="true" className={LIBELLE_MAJUSCULES}>
        Thème de couleur
      </p>
      <RadioCards legend="Thème de couleur" hideLegend options={THEMES.map(optionTheme)} value={theme} onValueChange={setTheme} />
      <p className="rounded-champ bg-surface px-4 py-3 text-detail text-texte-2 shadow-[inset_0_0_0_1px_var(--filet)]">
        Le thème s’applique tout de suite et reste enregistré sur cet appareil.
      </p>
    </section>
  );
}

type ErreursMotDePasse = { actuel?: string; nouveau?: string; generale?: string };

function MotDePasse() {
  const { show } = useToast();
  const enLigne = useEnLigne();
  const compte = useQuery(requetes.monCompte());
  const [actuel, setActuel] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [erreurs, setErreurs] = useState<ErreursMotDePasse>({});
  const [echecs, setEchecs] = useState(0);
  const champActuel = useRef<HTMLInputElement>(null);
  const champNouveau = useRef<HTMLInputElement>(null);
  const regles = reglesMotDePasse(nouveau, { actuel });

  const mutation = useMutation({
    mutationFn: changerMotDePasse,
    onSuccess: () => {
      setActuel("");
      setNouveau("");
      setErreurs({});
      show({ kind: "succes", message: "Mot de passe modifié. Vos autres sessions ont été fermées." });
    },
    onError: (error) => {
      const champs = error instanceof ApiError ? error.problem.errors : undefined;
      const suite: ErreursMotDePasse = { actuel: champs?.actuel?.[0], nouveau: champs?.nouveau?.[0] };
      if (!suite.actuel && !suite.nouveau) suite.generale = messageErreur(error);
      signaler(suite);
    },
  });

  function signaler(suite: ErreursMotDePasse) {
    setErreurs(suite);
    setEchecs((n) => n + 1);
    if (suite.actuel) champActuel.current?.focus();
    else if (suite.nouveau) champNouveau.current?.focus();
  }

  function enregistrer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (mutation.isPending) return;
    const suite: ErreursMotDePasse = {
      actuel: erreurMotDePasseActuel(actuel) ?? undefined,
      nouveau: erreurMotDePasse(nouveau, { egalAActuel: !!actuel && nouveau === actuel }) ?? undefined,
    };
    if (suite.actuel || suite.nouveau) return signaler(suite);
    setErreurs({});
    mutation.mutate({ actuel, nouveau });
  }

  return (
    <section aria-labelledby="compte-mot-de-passe" className={cn(PANNEAU, "flex flex-col gap-4")}>
      <h2 id="compte-mot-de-passe" className="font-titre text-titre-section font-extrabold">
        Mot de passe
      </h2>
      {/* Zone toujours présente pour que chaque refus soit annoncé. */}
      <div aria-live="assertive" aria-atomic="true">
        {erreurs.generale && (
          <Notice key={echecs} ton="erreur">
            {erreurs.generale}
          </Notice>
        )}
      </div>
      <form noValidate onSubmit={enregistrer} aria-busy={mutation.isPending || undefined} className="flex flex-col gap-[18px]">
        {/* Identifiant pour les gestionnaires de mots de passe (champ non affiché). */}
        <input type="email" name="email" autoComplete="username" value={compte.data?.email ?? ""} readOnly hidden />
        <Field label="Mot de passe actuel" error={erreurs.actuel}>
          <PasswordInput
            ref={champActuel}
            name="mot-de-passe-actuel"
            autoComplete="current-password"
            required
            maxLength={MOT_DE_PASSE_MAX}
            value={actuel}
            disabled={mutation.isPending}
            onChange={(e) => setActuel(e.target.value)}
          />
        </Field>
        <Field label="Nouveau mot de passe" error={erreurs.nouveau} hint={<ReglesMotDePasse regles={regles} libelleDifferent={REGLE_DIFFERENT_ACTUEL} />}>
          <PasswordInput
            ref={champNouveau}
            name="nouveau-mot-de-passe"
            autoComplete="new-password"
            required
            maxLength={MOT_DE_PASSE_MAX}
            value={nouveau}
            disabled={mutation.isPending}
            onChange={(e) => setNouveau(e.target.value)}
          />
        </Field>
        <Button type="submit" size="lg" fullWidth loading={mutation.isPending} loadingLabel="Enregistrement…" disabled={!enLigne}>
          Changer mon mot de passe
        </Button>
        <p className="text-detail text-texte-2">
          {enLigne ? "Vos autres sessions ouvertes (autres postes, téléphone) seront fermées." : "Disponible au retour du réseau."}
        </p>
      </form>
    </section>
  );
}

export function EcranCompte() {
  const enLigne = useEnLigne();
  const compte = useQuery(requetes.monCompte());
  const { deconnecter, enCours } = useDeconnexion();

  return (
    <main className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 px-4 pb-8 pt-6 lg:px-10 lg:pb-10 lg:pt-8">
      <h1 className="font-titre text-titre-ecran font-extrabold lg:text-titre-page">Compte</h1>
      {!enLigne && <BandeauHorsLigne misAJour={compte.dataUpdatedAt} sansDonnees="Les informations du compte s’afficheront au retour du réseau." />}
      <div className="grid items-start gap-5 lg:grid-cols-2 lg:gap-6">
        <div className="flex flex-col gap-5">
          <Informations />
          <Apparence />
        </div>
        <div className="flex flex-col gap-5">
          <MotDePasse />
          <Button variant="danger-contour" size="lg" fullWidth loading={enCours} loadingLabel="Déconnexion…" onClick={() => void deconnecter()}>
            <Icon name="logout" size={20} />
            Se déconnecter
          </Button>
        </div>
      </div>
    </main>
  );
}

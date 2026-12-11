"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input, PasswordInput } from "@/components/ui/Input";
import { Notice } from "@/components/ui/States";
import { ApiError, messageErreur } from "@/lib/api";
import { ROUTE_NOUVEAU_MOT_DE_PASSE } from "@/lib/navigation";
import { seConnecter } from "@/lib/services/auth";
import { ROLE_LIBELLES, type Role } from "@/lib/types";

/** Compte de démonstration transmis par le serveur, en développement uniquement. */
export type CompteDemo = { email: string; nomComplet: string; role: Role; motDePasse: string };

type Props = {
  /** Page à ouvrir après connexion, déjà validée par `cheminRetourSur` côté serveur. */
  cible: string;
  /** Vrai si l'URL porte `expiree=1`. */
  sessionExpiree: boolean;
  /** `null` hors développement ou hors AUTH_MODE=demo. */
  comptesDemo: readonly CompteDemo[] | null;
};

type Erreurs = { email?: string; motDePasse?: string };

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MESSAGE_GENERIQUE =
  "Connexion impossible pour le moment. Réessayez dans un instant ; si le problème persiste, prévenez l’administrateur.";

/** Message affiché au-dessus du formulaire. Aucun indice sur l'existence du compte. */
function messageConnexion(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return error.problem.detail ?? "Adresse e-mail ou mot de passe incorrect.";
    if (error.status === 0 || error.tropDeTentatives) return messageErreur(error);
  }
  return MESSAGE_GENERIQUE;
}

export function FormulaireConnexion({ cible, sessionExpiree, comptesDemo }: Props) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  /** Incrémenté à chaque échec : remet le focus sur l'e-mail et force l'annonce du message. */
  const [echecs, setEchecs] = useState(0);

  const enCours = useRef(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const motDePasseRef = useRef<HTMLInputElement>(null);
  const envoyerRef = useRef<HTMLButtonElement>(null);
  const idDemo = useId();

  // Après un échec, les champs sont réactivés au rendu suivant : le focus vient ensuite.
  useEffect(() => {
    if (echecs > 0) emailRef.current?.focus();
  }, [echecs]);

  async function envoyer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enCours.current) return;

    const emailNet = email.trim();
    const nouvelles: Erreurs = {};
    if (!emailNet) nouvelles.email = "Saisissez votre adresse e-mail.";
    else if (!RE_EMAIL.test(emailNet)) nouvelles.email = "Adresse e-mail invalide, par exemple nom@lespalmiers.ci.";
    if (!motDePasse) nouvelles.motDePasse = "Saisissez votre mot de passe.";
    setErreurs(nouvelles);
    if (nouvelles.email || nouvelles.motDePasse) {
      setErreurServeur(null);
      (nouvelles.email ? emailRef : motDePasseRef).current?.focus();
      return;
    }

    enCours.current = true;
    setEnvoi(true);
    setErreurServeur(null);
    try {
      const session = await seConnecter(emailNet, motDePasse);
      // Reste en chargement jusqu'à la navigation : pas de second envoi.
      // Mot de passe temporaire : choix du mot de passe d'abord (E-Etats), la page demandée ensuite.
      router.replace(session.doitChangerMotDePasse ? ROUTE_NOUVEAU_MOT_DE_PASSE : cible);
      router.refresh();
    } catch (error) {
      enCours.current = false;
      setEnvoi(false);
      setErreurServeur(messageConnexion(error));
      if (error instanceof ApiError && error.status === 401) setMotDePasse("");
      setEchecs((n) => n + 1);
    }
  }

  function remplir(compte: CompteDemo) {
    setEmail(compte.email);
    setMotDePasse(compte.motDePasse);
    setErreurs({});
    setErreurServeur(null);
    envoyerRef.current?.focus();
  }

  return (
    <div className="flex flex-col">
      {sessionExpiree && (
        <Notice ton="info" titre="Votre session a expiré" className="mb-[18px]">
          Par sécurité, reconnectez-vous pour continuer. Vous reviendrez ensuite à la page que vous consultiez.
        </Notice>
      )}

      {/* Zone toujours présente pour que chaque message d'erreur soit annoncé. */}
      <div aria-live="assertive" aria-atomic="true">
        {erreurServeur && (
          <Notice key={echecs} ton="erreur" className="mb-[18px]">
            {erreurServeur}
          </Notice>
        )}
      </div>

      <form noValidate onSubmit={envoyer} aria-busy={envoi || undefined} className="flex flex-col gap-[18px]">
        <Field label="Email" error={erreurs.email}>
          <Input
            ref={emailRef}
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={email}
            disabled={envoi}
            onChange={(e) => {
              setEmail(e.target.value);
              if (erreurs.email) setErreurs((x) => ({ ...x, email: undefined }));
            }}
          />
        </Field>

        <Field label="Mot de passe" error={erreurs.motDePasse}>
          <PasswordInput
            ref={motDePasseRef}
            name="password"
            autoComplete="current-password"
            required
            value={motDePasse}
            disabled={envoi}
            onChange={(e) => {
              setMotDePasse(e.target.value);
              if (erreurs.motDePasse) setErreurs((x) => ({ ...x, motDePasse: undefined }));
            }}
          />
        </Field>

        <Button
          ref={envoyerRef}
          type="submit"
          size="lg"
          fullWidth
          loading={envoi}
          loadingLabel="Connexion en cours…"
          className="mt-1.5"
        >
          Se connecter
        </Button>
      </form>

      {comptesDemo && (
        <section aria-labelledby={idDemo} className="mt-8 flex flex-col gap-1 border-t border-filet pt-4">
          <h2 id={idDemo} className="text-detail font-semibold text-texte-2">
            Comptes de démonstration (développement)
          </h2>
          <ul className="flex flex-col">
            {comptesDemo.map((compte) => {
              const libelle = ROLE_LIBELLES[compte.role];
              return (
                <li key={compte.email} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 text-detail leading-snug text-texte-2">
                    <span className="block font-semibold text-encre">
                      {libelle} · {compte.nomComplet}
                    </span>
                    <span className="block break-all">{compte.email}</span>
                  </span>
                  <Button
                    variant="fantome"
                    disabled={envoi}
                    aria-label={`Remplir avec le compte de ${compte.nomComplet} (${libelle})`}
                    onClick={() => remplir(compte)}
                  >
                    Remplir
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

"use client";

import { useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons/Icon";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { PasswordInput } from "@/components/ui/Input";
import { Notice } from "@/components/ui/States";
import { ApiError, messageErreur } from "@/lib/api";
import { cn } from "@/lib/cn";
import { REGLES_MOT_DE_PASSE, REGLE_MOT_DE_PASSE_LIBELLES, erreurMotDePasse, reglesMotDePasse } from "@/lib/mot-de-passe";
import { ROUTE_ACCUEIL, ROUTE_CONNEXION } from "@/lib/navigation";
import { changerMotDePasse, seDeconnecter } from "@/lib/services/auth";

/*
 * « Choisissez votre mot de passe » (planche E-Etats) : un seul champ et la liste des règles, cochées pendant
 * la frappe. « Différent du temporaire » reste neutre : seul le serveur peut le vérifier (il connaît
 * l'empreinte du temporaire). Après l'enregistrement : rechargement complet vers l'accueil (nouveau cookie,
 * layouts relus). Règles : lib/mot-de-passe.ts.
 */

export function FormulaireMotDePasse() {
  const [nouveau, setNouveau] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [sortie, setSortie] = useState(false);
  const [echecs, setEchecs] = useState(0);
  const champ = useRef<HTMLInputElement>(null);
  const regles = reglesMotDePasse(nouveau);

  async function enregistrer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (envoi) return;
    const locale = erreurMotDePasse(nouveau);
    if (locale) {
      setErreur(locale);
      setEchecs((n) => n + 1);
      champ.current?.focus();
      return;
    }
    setEnvoi(true);
    setErreur(null);
    try {
      await changerMotDePasse({ nouveau });
      window.location.replace(ROUTE_ACCUEIL);
    } catch (error) {
      setEnvoi(false);
      setErreur(error instanceof ApiError && error.problem.errors?.nouveau?.[0] ? error.problem.errors.nouveau[0] : messageErreur(error));
      setEchecs((n) => n + 1);
      champ.current?.focus();
    }
  }

  async function deconnecter() {
    setSortie(true);
    try {
      await seDeconnecter();
    } finally {
      window.location.replace(ROUTE_CONNEXION);
    }
  }

  return (
    <div className="flex flex-col gap-[18px]">
      <h1 className="font-titre text-titre-section font-extrabold">Choisissez votre mot de passe</h1>

      {/* Zone toujours présente pour que chaque refus soit annoncé. */}
      <div aria-live="assertive" aria-atomic="true">
        {erreur && (
          <Notice key={echecs} ton="erreur">
            {erreur}
          </Notice>
        )}
      </div>

      <form noValidate onSubmit={enregistrer} aria-busy={envoi || undefined} className="flex flex-col gap-[18px]">
        <Field
          label="Nouveau mot de passe"
          hint={
            <span className="mt-1 grid grid-cols-2 gap-x-2.5 gap-y-1">
              {REGLES_MOT_DE_PASSE.map((regle) => {
                const etat = regles[regle];
                return (
                  <span key={regle} className={cn("flex items-center gap-1.5", etat ? "text-honore-fg" : "text-texte-2")}>
                    {etat ? (
                      <Icon name="check" size={14} strokeWidth={2.6} className="shrink-0" />
                    ) : (
                      <span aria-hidden="true" className="size-3.5 shrink-0 rounded-full border-2 border-current" />
                    )}
                    {REGLE_MOT_DE_PASSE_LIBELLES[regle]}
                    <span className="sr-only">
                      {etat === null ? " : vérifié à l’enregistrement" : etat ? " : respectée" : " : pas encore respectée"}
                    </span>
                  </span>
                );
              })}
            </span>
          }
        >
          <PasswordInput
            ref={champ}
            name="nouveau-mot-de-passe"
            autoComplete="new-password"
            autoFocus
            required
            maxLength={256}
            value={nouveau}
            disabled={envoi}
            onChange={(e) => setNouveau(e.target.value)}
          />
        </Field>

        <Button type="submit" size="lg" fullWidth loading={envoi} loadingLabel="Enregistrement…">
          Enregistrer mon mot de passe
        </Button>
      </form>

      <Button variant="fantome" fullWidth loading={sortie} loadingLabel="Déconnexion…" onClick={() => void deconnecter()}>
        <Icon name="logout" size={18} />
        Se déconnecter
      </Button>
    </div>
  );
}

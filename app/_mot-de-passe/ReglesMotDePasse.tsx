import { Icon } from "@/components/icons/Icon";
import { cn } from "@/lib/cn";
import { REGLES_MOT_DE_PASSE, REGLE_MOT_DE_PASSE_LIBELLES, type RegleMotDePasse } from "@/lib/mot-de-passe";

/*
 * Liste des règles du nouveau mot de passe, cochées pendant la frappe (planche E-Etats, « Choisissez votre
 * mot de passe »), à placer dans le `hint` du `Field`. Partagée par la première connexion et l'écran Compte.
 * Une règle `null` (inconnue) reste neutre et se lit « vérifié à l’enregistrement ».
 */
export function ReglesMotDePasse({
  regles,
  libelleDifferent = REGLE_MOT_DE_PASSE_LIBELLES.different,
}: {
  regles: Record<RegleMotDePasse, boolean | null>;
  /** « Différent du temporaire » (première connexion, par défaut) ou « Différent de l’actuel » (Compte). */
  libelleDifferent?: string;
}) {
  return (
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
            {regle === "different" ? libelleDifferent : REGLE_MOT_DE_PASSE_LIBELLES[regle]}
            <span className="sr-only">{etat === null ? " : vérifié à l’enregistrement" : etat ? " : respectée" : " : pas encore respectée"}</span>
          </span>
        );
      })}
    </span>
  );
}

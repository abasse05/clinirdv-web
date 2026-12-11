import type { Metadata } from "next";
import { EcranCompte } from "./EcranCompte";

export const metadata: Metadata = { title: "Compte" };

/**
 * Compte de l'utilisateur connecté, trois rôles (maquettes C-Bleu-Mobile 01 « Apparence », E-Etats) :
 * informations, thème, mot de passe, déconnexion. Accès : layout `(app)` (session obligatoire).
 */
export default function ComptePage() {
  return <EcranCompte />;
}

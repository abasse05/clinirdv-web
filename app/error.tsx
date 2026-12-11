"use client";

import { EcranErreur } from "./_etats/EcranErreur";

/** Erreur inattendue hors de l'application connectée (connexion, kit) ou dans un layout de section. */
export default function Erreur({ error, retry }: { error: unknown; retry: () => void }) {
  return <EcranErreur error={error} retry={retry} />;
}

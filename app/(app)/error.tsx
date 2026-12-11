"use client";

import { EcranErreur } from "../_etats/EcranErreur";

/** Erreur inattendue d'un écran connecté : affichée dans la coque (barre latérale, barre d'onglets). */
export default function ErreurApplication({ error, retry }: { error: unknown; retry: () => void }) {
  return <EcranErreur error={error} retry={retry} />;
}

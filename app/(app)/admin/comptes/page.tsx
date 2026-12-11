import type { Metadata } from "next";
import { lireFiltreComptes } from "@/lib/comptes";
import { EcranComptes } from "./EcranComptes";

export const metadata: Metadata = { title: "Comptes" };

/** Identifiant lisible dans l'URL (même forme que celle acceptée par les routes /api). */
const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;

type Params = Record<string, string | string[] | undefined>;

/**
 * Comptes utilisateurs, Admin (maquettes G-Mobile 03 à 06, G-Bureau-Comptes, BL-GComptes, E-Etats).
 * `?filtre=Admin|Secretaire|Medecin|desactives`, `?compte=<id>` (panneau d'actions), `?nouveau=1[&medecin=<id>]`
 * (création, fiche médecin pré-choisie depuis « Créer son compte »). Une valeur invalide est ignorée.
 * Accès : layout `admin/` (`exigerRole(["Admin"])`).
 */
export default async function ComptesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { filtre, compte, nouveau, medecin } = await searchParams;
  const id = (v: string | string[] | undefined) => (typeof v === "string" && RE_ID.test(v) ? v : null);
  const creation = nouveau === "1";
  return (
    <EcranComptes
      filtre={lireFiltreComptes(typeof filtre === "string" ? filtre : null)}
      compte={creation ? null : id(compte)}
      nouveau={creation}
      medecin={creation ? id(medecin) : null}
    />
  );
}

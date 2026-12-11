import type { Metadata } from "next";
import { EcranMedecins } from "./EcranMedecins";

export const metadata: Metadata = { title: "Médecins" };

/** Identifiant lisible dans l'URL (même forme que celle acceptée par les routes /api). */
const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;

type Params = Record<string, string | string[] | undefined>;

/**
 * Gestion des médecins, Admin (maquettes G-Mobile 01-02, G-Bureau-Medecins, BL-GMedecins, E-Etats).
 * `?medecin=<id>` ouvre la fiche, `?nouveau=1` le formulaire de création ; une valeur invalide est ignorée.
 * Accès : layout `admin/` (`exigerRole(["Admin"])`).
 */
export default async function MedecinsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { medecin, nouveau } = await searchParams;
  const id = typeof medecin === "string" && RE_ID.test(medecin) ? medecin : null;
  return <EcranMedecins medecin={nouveau === "1" ? null : id} nouveau={nouveau === "1"} />;
}

import type { Metadata } from "next";
import { RECHERCHE_MAX } from "@/lib/patients";
import { EcranPatients } from "./EcranPatients";

export const metadata: Metadata = { title: "Patients" };

/** Identifiant lisible dans l'URL (même forme que celle acceptée par les routes /api). */
const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;

type Params = Record<string, string | string[] | undefined>;

/**
 * Patients (maquettes P-Mobile, P-Bureau, BL-Patients, E-Etats).
 * `?q=<recherche>&page=<n>&patient=<id>` : une valeur absente ou invalide est ignorée (toute la liste, page 1,
 * aucune fiche ouverte). `?patient=` ouvre la fiche (lien « Voir la fiche du patient » de l'agenda et du médecin).
 */
export default async function PatientsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { q, page, patient } = await searchParams;
  const texte = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);
  const recherche = (texte(q) ?? "").slice(0, RECHERCHE_MAX);
  const numero = Number(texte(page));
  const id = texte(patient);
  return (
    <EcranPatients
      q={recherche}
      page={Number.isInteger(numero) && numero >= 1 && numero <= 100_000 ? numero : 1}
      patient={id && RE_ID.test(id) ? id : null}
    />
  );
}

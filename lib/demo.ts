/**
 * Données de démonstration (Clinique Les Palmiers – Cocody, lundi 7 décembre 2026).
 * Utilisées par la page /kit/metier et, plus tard, par les maquettes avant
 * branchement de l'API. À ne jamais importer dans le code de production.
 */
import type { AuditEntry, Creneau, Medecin, MedecinResume, PatientResume, RendezVous, Session, StatutRdv } from "./types";

export const JOUR_DEMO = "2026-12-07";
/** 09h20 heure d'Abidjan (UTC+0). */
export const MAINTENANT_DEMO = new Date("2026-12-07T09:20:00Z");

export const MEDECINS: Medecin[] = [
  { id: "m-np", nom: "N’Guessan", prenoms: "Paul", specialite: "Médecine générale", actif: true, dureeCreneau: 30, horaires: [1, 2, 3, 4, 5].flatMap((j) => [{ jour: j as 1, debut: "08:00", fin: "12:00" }, { jour: j as 1, debut: "14:00", fin: "17:00" }]) },
  { id: "m-km", nom: "Koné", prenoms: "Mariam", specialite: "Pédiatrie", actif: true, dureeCreneau: 30, horaires: [1, 2, 3, 4, 5, 6].map((j) => ({ jour: j as 1, debut: "08:00", fin: "12:00" })) },
  { id: "m-bf", nom: "Bamba", prenoms: "Fatou", specialite: "Gynécologie", actif: true, dureeCreneau: 30, horaires: [1, 3, 5].flatMap((j) => [{ jour: j as 1, debut: "08:00", fin: "12:00" }, { jour: j as 1, debut: "14:00", fin: "17:00" }]) },
  { id: "m-yk", nom: "Yao", prenoms: "Kouadio", specialite: "Cardiologie", actif: true, dureeCreneau: 30, horaires: [1, 4].map((j) => ({ jour: j as 1, debut: "08:00", fin: "17:00" })) },
  { id: "m-ec", nom: "Ehui", prenoms: "Clarisse", specialite: "Médecine générale", actif: false, motifInactivite: "En congé jusqu’au lundi 14 décembre", dureeCreneau: 30, horaires: [] },
];

const med = (id: string): MedecinResume => {
  const m = MEDECINS.find((x) => x.id === id)!;
  return { id: m.id, nom: m.nom, prenoms: m.prenoms, specialite: m.specialite };
};

export const PATIENTS: PatientResume[] = [
  { id: "p-412", nom: "Kouassi", prenoms: "Aya", sexe: "Femme", dateNaissance: "1981-03-14", telephone: "+2250708123456" },
  { id: "p-087", nom: "Traoré", prenoms: "Ibrahim", sexe: "Homme", dateNaissance: "2021-05-02", telephone: "+2250747901123" },
  { id: "p-233", nom: "Diabaté", prenoms: "Awa", sexe: "Femme", dateNaissance: "1997-08-21", telephone: "+2250758332109" },
  { id: "p-301", nom: "Ouattara", prenoms: "Seydou", sexe: "Homme", dateNaissance: "1968-02-11", telephone: "+2250707648815" },
  { id: "p-519", nom: "Konan", prenoms: "Affoué", sexe: "Femme", dateNaissance: "1989-06-30", telephone: "+2250749127044" },
  { id: "p-144", nom: "Coulibaly", prenoms: "Adama", sexe: "Homme", dateNaissance: "2020-01-09", telephone: "+2250788054162" },
  { id: "p-608", nom: "Gnagne", prenoms: "Christelle", sexe: "Femme", dateNaissance: "1995-04-17", telephone: "+2250759261307" },
  { id: "p-377", nom: "Kacou", prenoms: "Jean-Marc", sexe: "Homme", dateNaissance: "1960-10-03", telephone: "+2250777415230" },
];

const pat = (id: string) => PATIENTS.find((p) => p.id === id)!;

function rdv(id: string, heure: string, patientId: string, medecinId: string, motif: string, statut: StatutRdv, extra: Partial<RendezVous> = {}): RendezVous {
  const debut = new Date(`${JOUR_DEMO}T${heure}:00Z`);
  const fin = new Date(debut.getTime() + 30 * 60000);
  return {
    id,
    patient: pat(patientId),
    medecin: med(medecinId),
    debut: debut.toISOString(),
    fin: fin.toISOString(),
    motif,
    statut,
    rappelSms: true,
    creePar: "Yapi Adjoua",
    creeLe: "2026-12-02T09:14:00Z",
    version: "AAAAAAAAB9E=",
    ...extra,
  };
}

export const RDV_DU_JOUR: RendezVous[] = [
  rdv("r-1", "08:00", "p-412", "m-np", "Suivi tension", "Honore"),
  rdv("r-2", "08:30", "p-087", "m-km", "Vaccin ROR", "Honore"),
  rdv("r-3", "09:00", "p-233", "m-bf", "Échographie T2", "Absent"),
  rdv("r-4", "09:30", "p-301", "m-yk", "ECG de contrôle", "Planifie"),
  rdv("r-5", "10:00", "p-519", "m-np", "Fièvre persistante", "Planifie", { precisions: "Contrôle après traitement." }),
  rdv("r-6", "10:30", "p-144", "m-km", "Toux", "Annule", { motifAnnulation: "DemandePatient", commentaireAnnulation: "Patient en déplacement à Bouaké" }),
  rdv("r-7", "11:00", "p-608", "m-bf", "Consultation prénatale", "Planifie"),
  rdv("r-8", "14:00", "p-377", "m-yk", "Bilan tensionnel", "Planifie"),
];

/** Créneaux de Dr N'Guessan le mardi 8 décembre (pour SlotPicker). */
export function creneauxDemo(date = "2026-12-08"): Creneau[] {
  const pris = new Set(["08:00", "09:00", "09:30", "11:00", "14:00", "15:30", "16:30"]);
  const heures = ["08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30"];
  return heures.map((h) => {
    const debut = new Date(`${date}T${h}:00Z`);
    return { debut: debut.toISOString(), fin: new Date(debut.getTime() + 30 * 60000).toISOString(), disponible: !pris.has(h) };
  });
}

export const SESSIONS: Record<"secretaire" | "medecin" | "admin", Session> = {
  secretaire: { id: "u-ya", nomComplet: "Yapi Adjoua", email: "secretariat@lespalmiers.ci", role: "Secretaire", medecinId: null, theme: "terracotta" },
  medecin: { id: "u-np", nomComplet: "Dr N’Guessan Paul", email: "n.paul@lespalmiers.ci", role: "Medecin", medecinId: "m-np", theme: "terracotta" },
  admin: { id: "u-ks", nomComplet: "Kouadio Serge", email: "s.kouadio@lespalmiers.ci", role: "Admin", medecinId: null, theme: "bleu" },
};

export const AUDIT_DEMO: AuditEntry[] = [
  {
    id: "a-418",
    reference: "AUD-20261207-0418",
    date: "2026-12-07T08:58:12Z",
    utilisateur: { id: "u-ya", nomComplet: "Yapi Adjoua", role: "Secretaire" },
    type: "Modification",
    action: "Modification de patient",
    entite: { type: "Patient", id: "p-412", libelle: "Kouassi Aya · n° P-00412" },
    poste: "Accueil 1",
    adresseIp: "10.0.0.24",
    changements: [
      { champ: "telephone", libelle: "Téléphone", avant: "+225 07 08 12 34 65", apres: "+225 07 08 12 34 56" },
      { champ: "adresse", libelle: "Adresse", avant: "Cocody Riviera 2, Abidjan", apres: "Cocody Angré, 8ᵉ tranche, Abidjan" },
    ],
    champsInchanges: [
      { libelle: "Nom", valeur: "Kouassi" },
      { libelle: "Prénoms", valeur: "Aya" },
      { libelle: "Sexe", valeur: "Femme" },
      { libelle: "Date de naissance", valeur: "14/03/1981" },
    ],
  },
  {
    id: "a-421",
    reference: "AUD-20261207-0421",
    date: "2026-12-07T09:02:40Z",
    utilisateur: { id: "u-km", nomComplet: "Dr Koné Mariam", role: "Medecin" },
    type: "Annulation",
    action: "Annulation de RDV",
    entite: { type: "RendezVous", id: "r-6", libelle: "Coulibaly Adama · lun. 7 déc. 10h30" },
    poste: "Consultation 3",
  },
  {
    id: "a-415",
    reference: "AUD-20261207-0415",
    date: "2026-12-07T08:44:03Z",
    utilisateur: { id: null, nomComplet: "p.assi@lespalmiers.ci", role: null },
    type: "ConnexionRefusee",
    action: "Connexion refusée",
    entite: { type: "Session", id: null, libelle: "Compte désactivé · 3ᵉ tentative" },
    adresseIp: "10.0.0.31",
  },
];

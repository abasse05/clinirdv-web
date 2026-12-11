/**
 * Données de démonstration (Clinique Les Palmiers – Cocody, semaines 45 à 51 de 2026).
 *
 * Importées uniquement par :
 * - les vitrines /kit et /kit/metier ;
 * - le magasin de démo du serveur (lib/server/demo/), qui sert les routes BFF /api/... en mode démo.
 * Un écran ne l'importe jamais : il passe par lib/services/* (règle ESLint).
 *
 * Jeu cohérent entre les rôles :
 * - lundi 7 décembre écrit à la main : journée de Dr N'Guessan = maquette M-Bureau,
 *   autres médecins = maquette C-Bureau-Tableau ;
 * - semaines 45 à 51 complétées par un générateur déterministe (une graine fixe par série) ;
 * - deux patients à nom long, hors maquettes, avec quelques RDV en semaine 51 (noms jamais tronqués).
 * - « maintenant » = INSTANT_DEMO (lib/horloge.ts), lundi 7 décembre 2026 à 09h20.
 */
import { INSTANT_DEMO, ajouterJours, jourDeSemaine, jourIso } from "./horloge";
import type {
  AuditEntry,
  Compte,
  Creneau,
  Medecin,
  MedecinResume,
  MotifAnnulation,
  Patient,
  PatientResume,
  PlageHoraire,
  RendezVous,
  Session,
  StatutRdv,
} from "./types";

export const MAINTENANT_DEMO = new Date(INSTANT_DEMO);
export const JOUR_DEMO = jourIso(MAINTENANT_DEMO);

/* ------------------------------------------------------------------ */
/* Médecins                                                            */
/* ------------------------------------------------------------------ */

const plages = (jours: number[], ...creneaux: [string, string][]): PlageHoraire[] =>
  jours.flatMap((j) => creneaux.map(([debut, fin]) => ({ jour: j as PlageHoraire["jour"], debut, fin })));

/** Version initiale de toute ressource versionnée de démo (RDV, patients, médecins, comptes), comme un rowversion. */
const VERSION_INITIALE = "AAAAAAAAB9E=";

export const MEDECINS: Medecin[] = [
  {
    id: "m-np",
    nom: "N’Guessan",
    prenoms: "Paul",
    specialite: "Médecine générale",
    actif: true,
    dureeCreneau: 30,
    // Le lundi après-midi s'arrête à 16h00 (maquette M-Bureau : « 2 créneaux libres »).
    horaires: [...plages([1], ["08:00", "12:00"], ["14:00", "16:00"]), ...plages([2, 3, 4, 5], ["08:00", "12:00"], ["14:00", "17:00"])],
    utilisateurId: "u-np",
    version: VERSION_INITIALE,
  },
  { id: "m-km", nom: "Koné", prenoms: "Mariam", specialite: "Pédiatrie", actif: true, dureeCreneau: 30, horaires: plages([1, 2, 3, 4, 5, 6], ["08:00", "12:00"]), utilisateurId: "u-km", version: VERSION_INITIALE },
  { id: "m-bf", nom: "Bamba", prenoms: "Fatou", specialite: "Gynécologie", actif: true, dureeCreneau: 30, horaires: plages([1, 3, 5], ["08:00", "12:00"], ["14:00", "17:00"]), utilisateurId: "u-bf", version: VERSION_INITIALE },
  { id: "m-yk", nom: "Yao", prenoms: "Kouadio", specialite: "Cardiologie", actif: true, dureeCreneau: 30, horaires: plages([1, 4], ["08:00", "17:00"]), utilisateurId: "u-yk", version: VERSION_INITIALE },
  // Sans compte : sert à tester « Créer son compte » depuis la fiche (maquette G-Mobile 04).
  { id: "m-kd", nom: "Kambiré", prenoms: "Désiré", specialite: "Ophtalmologie", actif: true, dureeCreneau: 30, horaires: plages([2, 4, 6], ["08:00", "12:00"]), utilisateurId: null, version: VERSION_INITIALE },
  {
    id: "m-ec",
    nom: "Ehui",
    prenoms: "Clarisse",
    specialite: "Médecine générale",
    actif: false,
    motifInactivite: "En congé",
    dateRetour: "2026-12-14",
    dureeCreneau: 30,
    horaires: [],
    utilisateurId: "u-ec",
    version: VERSION_INITIALE,
  },
];

const med = (id: string): MedecinResume => {
  const m = MEDECINS.find((x) => x.id === id)!;
  return { id: m.id, nom: m.nom, prenoms: m.prenoms, specialite: m.specialite };
};

/* ------------------------------------------------------------------ */
/* Patients                                                            */
/* ------------------------------------------------------------------ */

type LignePatient = [id: string, nom: string, prenoms: string, sexe: "Homme" | "Femme", naissance: string, telephone: string, creeLe: string, adresse?: string];

const LIGNES_PATIENTS: LignePatient[] = [
  ["p-412", "Kouassi", "Aya", "Femme", "1981-03-14", "+2250708123456", "2023-02-10T10:12:00Z", "Cocody Angré, 8ᵉ tranche, Abidjan"],
  ["p-087", "Traoré", "Ibrahim", "Homme", "2021-05-02", "+2250747901123", "2021-06-14T09:30:00Z", "Cocody Riviera 3, Abidjan"],
  ["p-233", "Diabaté", "Awa", "Femme", "1997-08-21", "+2250758332109", "2024-04-02T11:05:00Z"],
  ["p-301", "Ouattara", "Seydou", "Homme", "1968-02-11", "+2250707648815", "2022-09-19T08:40:00Z", "Bingerville, Abidjan"],
  ["p-519", "Konan", "Affoué", "Femme", "1989-06-30", "+2250749127044", "2025-01-08T15:22:00Z"],
  ["p-144", "Coulibaly", "Adama", "Homme", "2020-01-09", "+2250788054162", "2020-02-03T10:00:00Z"],
  ["p-608", "Gnagne", "Christelle", "Femme", "1995-04-17", "+2250759261307", "2026-06-11T09:48:00Z"],
  ["p-377", "Kacou", "Jean-Marc", "Homme", "1960-10-03", "+2250777415230", "2021-11-23T14:15:00Z", "Cocody Saint-Jean, Abidjan"],
  ["p-205", "Koffi", "Ange", "Homme", "1992-05-19", "+2250741296308", "2024-08-12T09:05:00Z", "Cocody Danga, Abidjan"],
  ["p-118", "Bamba", "Koffi", "Homme", "1975-09-02", "+2250505318742", "2022-03-29T16:10:00Z"],
  ["p-266", "Yao", "Adjoua", "Femme", "1986-12-23", "+2250102457719", "2023-07-04T08:25:00Z"],
  ["p-342", "Dosso", "Karim", "Homme", "1979-07-08", "+2250701839264", "2022-12-12T10:45:00Z"],
  ["p-455", "Ehui", "Marcelle", "Femme", "1971-01-27", "+2250545902318", "2024-10-21T13:30:00Z"],
  ["p-489", "Sylla", "Mariétou", "Femme", "1983-11-05", "+2250778216493", "2025-05-16T09:00:00Z"],
  ["p-398", "Brou", "Estelle", "Femme", "1964-08-14", "+2252722445170", "2021-03-08T11:20:00Z", "Cocody II Plateaux, Abidjan"],
  ["p-704", "Aka", "Bénédicte", "Femme", "1958-02-19", "+2250767104582", "2025-09-30T10:35:00Z"],
  ["p-621", "Diallo", "Moussa", "Homme", "1955-06-25", "+2250171624058", "2023-12-05T08:50:00Z"],
  ["p-633", "Kambou", "Rokia", "Femme", "2019-09-14", "+2250749552871", "2019-10-01T09:10:00Z"],
  ["p-640", "N’Dri", "Yann", "Homme", "2022-02-03", "+2250708991244", "2022-03-15T10:30:00Z"],
  ["p-646", "Assi", "Grâce", "Femme", "2017-07-21", "+2250556120938", "2018-01-09T14:00:00Z"],
  ["p-657", "Soro", "Fatim", "Femme", "2015-12-01", "+2250104772369", "2016-02-22T11:40:00Z"],
  ["p-662", "Kouadio", "Emmanuel", "Homme", "2018-03-26", "+2250767551832", "2018-05-07T09:15:00Z"],
  ["p-673", "Adou", "Michel", "Homme", "1972-04-15", "+2250727839105", "2024-01-17T15:05:00Z"],
  ["p-684", "Kra", "Lucien", "Homme", "1948-11-30", "+2250708456213", "2020-08-26T10:20:00Z"],
  ["p-695", "Coulibaly", "Aminata", "Femme", "1978-05-05", "+2250759817426", "2025-11-03T08:55:00Z"],
  ["p-697", "Konaté", "Ali", "Homme", "1985-10-17", "+2250712983470", "2023-05-25T12:10:00Z"],
  // Créés pendant la semaine 49.
  ["p-668", "Tanoh", "Prisca", "Femme", "1987-09-09", "+2250574126630", "2026-12-01T08:35:00Z"],
  ["p-679", "Yéo", "Mariam", "Femme", "2001-06-18", "+2250140593827", "2026-12-02T10:05:00Z"],
  ["p-651", "Beugré", "Junior", "Homme", "2023-04-11", "+2250789340216", "2026-12-03T09:20:00Z"],
  ["p-690", "Amani", "Ruth", "Femme", "1994-01-22", "+2250597245108", "2026-12-04T14:45:00Z"],
  // Créés le lundi 7 décembre, avant 09h20 (semaine 50).
  ["p-702", "Zadi", "Hervé", "Homme", "1999-03-30", "+2250150734286", "2026-12-07T07:52:00Z"],
  ["p-703", "Touré", "Salimata", "Femme", "1993-10-11", "+2250586231947", "2026-12-07T08:20:00Z"],
  ["p-701", "Kouamé", "Nadège", "Femme", "1990-04-02", "+2250709883152", "2026-12-07T09:11:00Z"],
  // Noms longs, hors maquettes : affichage d'un nom long partout (voir RDV_NOMS_LONGS).
  ["p-711", "N’Guessan", "Kouassi Affoué Marie-Laure", "Femme", "1986-09-25", "+2250709456123", "2025-03-11T10:40:00Z", "Cocody Riviera Palmeraie, Abidjan"],
  ["p-712", "Bamba", "Koffi Kouadio Jean-Marie Célestin", "Homme", "1971-02-08", "+2250564718293", "2024-06-19T15:25:00Z"],
];

/**
 * Patients à nom long : jamais tirés par le générateur, pour que les RDV générés (et donc les maquettes)
 * restent identiques ; leurs RDV sont écrits à la main dans RDV_NOMS_LONGS.
 */
const PATIENTS_NOMS_LONGS: ReadonlySet<string> = new Set(["p-711", "p-712"]);

export const PATIENTS: Patient[] = LIGNES_PATIENTS.map(([id, nom, prenoms, sexe, dateNaissance, telephone, creeLe, adresse]) => ({
  id,
  numeroDossier: `P-${id.slice(2).padStart(5, "0")}`,
  nom,
  prenoms,
  sexe,
  dateNaissance,
  telephone,
  adresse: adresse ?? null,
  creeLe,
  creePar: "Yapi Adjoua",
  version: VERSION_INITIALE,
}));

const patient = (id: string): Patient => {
  const p = PATIENTS.find((x) => x.id === id);
  if (!p) throw new Error(`Patient de démo inconnu : ${id}`);
  return p;
};

const resume = (p: Patient): PatientResume => ({
  id: p.id,
  nom: p.nom,
  prenoms: p.prenoms,
  telephone: p.telephone,
  sexe: p.sexe,
  dateNaissance: p.dateNaissance,
});

/* ------------------------------------------------------------------ */
/* Rendez-vous écrits à la main                                        */
/* ------------------------------------------------------------------ */


function rdv(
  id: string,
  jour: string,
  heure: string,
  patientId: string,
  medecinId: string,
  motif: string,
  statut: StatutRdv,
  extra: Partial<RendezVous> = {},
): RendezVous {
  const debut = new Date(`${jour}T${heure}:00Z`);
  const duree = MEDECINS.find((m) => m.id === medecinId)!.dureeCreneau;
  return {
    id,
    patient: resume(patient(patientId)),
    medecin: med(medecinId),
    debut: debut.toISOString(),
    fin: new Date(debut.getTime() + duree * 60_000).toISOString(),
    motif,
    statut,
    rappelSms: true,
    creePar: "Yapi Adjoua",
    creeLe: "2026-12-02T09:14:00Z",
    version: VERSION_INITIALE,
    ...extra,
  };
}

const J = JOUR_DEMO;

const RDV_ECRITS: RendezVous[] = [
  // Lundi 7 décembre, ordre chronologique.
  rdv("r-0701", J, "08:00", "p-412", "m-np", "Suivi tension", "Honore"),
  rdv("r-0702", J, "08:30", "p-118", "m-np", "Douleurs lombaires", "Honore"),
  rdv("r-0703", J, "08:30", "p-087", "m-km", "Vaccin ROR", "Honore"),
  rdv("r-0704", J, "09:00", "p-266", "m-np", "Consultation", "Absent"),
  rdv("r-0705", J, "09:00", "p-233", "m-bf", "Échographie T2", "Absent"),
  rdv("r-0706", J, "09:30", "p-301", "m-yk", "ECG de contrôle", "Planifie"),
  rdv("r-0707", J, "09:30", "p-205", "m-np", "Toux persistante", "Planifie", { precisions: "Depuis une semaine, sans fièvre.", creeLe: "2026-12-04T10:02:00Z" }),
  rdv("r-0708", J, "10:00", "p-519", "m-np", "Suivi · fièvre persistante", "Planifie", { precisions: "Contrôle après traitement." }),
  rdv("r-0709", J, "10:30", "p-342", "m-np", "Renouvellement ordonnance", "Annule", { motifAnnulation: "DemandePatient", commentaireAnnulation: "Le patient rappellera pour une nouvelle date." }),
  rdv("r-0710", J, "10:30", "p-144", "m-km", "Toux", "Annule", { motifAnnulation: "DemandePatient", commentaireAnnulation: "Patient en déplacement à Bouaké" }),
  rdv("r-0711", J, "11:00", "p-608", "m-bf", "Consultation prénatale", "Planifie"),
  rdv("r-0712", J, "11:30", "p-455", "m-np", "Résultats d’analyses", "Planifie"),
  rdv("r-0713", J, "14:00", "p-489", "m-np", "Renouvellement ordonnance", "Planifie"),
  rdv("r-0714", J, "14:00", "p-377", "m-yk", "Bilan tensionnel", "Planifie"),
  rdv("r-0715", J, "14:30", "p-702", "m-np", "Certificat médical", "Planifie", { creeLe: "2026-12-07T07:55:00Z" }),
  rdv("r-0716", J, "15:30", "p-398", "m-np", "Suivi diabète", "Planifie"),
  rdv("r-0717", J, "15:30", "p-704", "m-bf", "Contrôle", "Annule", { motifAnnulation: "DemandePatient", commentaireAnnulation: "Reporté à la demande de la famille" }),
  rdv("r-0718", J, "16:00", "p-703", "m-bf", "Suivi post-natal", "Planifie", { creeLe: "2026-12-07T08:22:00Z" }),
  rdv("r-0719", J, "16:30", "p-621", "m-yk", "Résultats Holter", "Planifie"),
  // Mardi 8 : créneau en conflit à 10h00 et RDV créé à 09h14 (journal d'AD-Bureau).
  rdv("r-0801", "2026-12-08", "10:00", "p-684", "m-kd", "Baisse de vision", "Planifie"),
  rdv("r-0802", "2026-12-08", "10:30", "p-519", "m-kd", "Contrôle de la vue", "Planifie", { creeLe: "2026-12-07T09:14:00Z" }),
  // Lundi 14 : prochaine consultation de Dr N'Guessan après sa journée vide du samedi 12 (M-Mobile 04).
  rdv("r-1401", "2026-12-14", "08:00", "p-701", "m-np", "Consultation", "Planifie", { creeLe: "2026-12-07T09:12:00Z" }),
  // Historique : « Dernière visite : 12 août 2026 » de Koffi Ange (M-Bureau).
  rdv("r-h001", "2026-08-12", "10:00", "p-205", "m-np", "Bronchite", "Honore", { creeLe: "2026-08-10T15:40:00Z" }),
];

/* ------------------------------------------------------------------ */
/* Rendez-vous générés (semaines 45 à 51)                              */
/* ------------------------------------------------------------------ */

const MOTIFS_PAR_SPECIALITE: Record<string, string[]> = {
  "Médecine générale": ["Consultation", "Fièvre", "Toux", "Maux de tête", "Suivi tension", "Renouvellement ordonnance", "Certificat médical", "Douleurs abdominales", "Bilan de santé"],
  Pédiatrie: ["Vaccin", "Fièvre", "Toux", "Suivi de croissance", "Diarrhée", "Éruption cutanée"],
  Gynécologie: ["Consultation prénatale", "Échographie", "Suivi post-natal", "Contraception", "Frottis de dépistage"],
  Cardiologie: ["ECG de contrôle", "Bilan tensionnel", "Résultats Holter", "Essoufflement", "Palpitations"],
  Ophtalmologie: ["Baisse de vision", "Contrôle de la vue", "Conjonctivite", "Fond d’œil"],
};

const MOTIFS_ANNULATION_GENERES: MotifAnnulation[] = ["DemandePatient", "DemandePatient", "MedecinIndisponible", "PatientHospitalise", "ErreurSaisie"];

/** Générateur pseudo-aléatoire à graine fixe (mulberry32) : mêmes données à chaque démarrage. */
function generateur(graine: number) {
  let a = graine;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ageAu(dateNaissance: string, jour: string): number {
  const [an, mois, j] = dateNaissance.split("-").map(Number);
  const [ra, rm, rj] = jour.split("-").map(Number);
  return ra - an - (rm < mois || (rm === mois && rj < j) ? 1 : 0);
}

/** Patients qui peuvent consulter ce médecin ce jour-là (enfants en pédiatrie, femmes en gynécologie). */
function eligible(p: Patient, m: Medecin, jour: string): boolean {
  if (p.creeLe.slice(0, 10) > jour) return false;
  const age = ageAu(p.dateNaissance, jour);
  if (m.specialite === "Pédiatrie") return age < 16;
  if (m.specialite === "Gynécologie") return p.sexe === "Femme" && age >= 16;
  return age >= 16;
}

function heuresDuCreneau(plage: PlageHoraire, duree: number): string[] {
  const enMinutes = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
  const heures: string[] = [];
  for (let t = enMinutes(plage.debut); t + duree <= enMinutes(plage.fin); t += duree) {
    heures.push(`${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`);
  }
  return heures;
}

type OptionsGeneration = {
  /** Graine du générateur : une graine par appel, pour que chaque série reste stable quand une autre change. */
  graine: number;
  du: string;
  au: string;
  /** Préfixe des identifiants (`r-g001`, `r-n001`…). */
  prefixe: string;
  /** Taux de remplissage des créneaux d'un jour. */
  remplissage: (jour: string) => number;
  /** Patients jamais tirés (historique écrit à la main à préserver). */
  exclus?: ReadonlySet<string>;
};

function genererRendezVous(existants: RendezVous[], { graine, du, au, prefixe, remplissage, exclus }: OptionsGeneration): RendezVous[] {
  const alea = generateur(graine);
  const choisir = <T,>(liste: readonly T[]): T => liste[Math.floor(alea() * liste.length)];
  const maintenant = MAINTENANT_DEMO.getTime();

  const occupes = new Set(existants.map((r) => `${r.medecin.id}|${r.debut}`));
  const patientsDuJour = new Set(existants.map((r) => `${r.debut.slice(0, 10)}|${r.patient.id}`));
  const generes: RendezVous[] = [];

  for (let jour = du; jour <= au; jour = ajouterJours(jour, 1)) {
    const js = jourDeSemaine(jour);
    if (js === 7 || jour === JOUR_DEMO) continue; // dimanche fermé ; lundi 7 écrit à la main
    const taux = remplissage(jour);

    for (const m of MEDECINS) {
      if (!m.actif) continue;
      for (const plage of m.horaires.filter((p) => p.jour === js)) {
        for (const heure of heuresDuCreneau(plage, m.dureeCreneau)) {
          const debut = new Date(`${jour}T${heure}:00Z`);
          if (occupes.has(`${m.id}|${debut.toISOString()}`) || alea() > taux) continue;

          const candidats = PATIENTS.filter((p) => eligible(p, m, jour) && !patientsDuJour.has(`${jour}|${p.id}`) && !exclus?.has(p.id));
          if (candidats.length === 0) continue;
          const p = choisir(candidats);

          const passe = debut.getTime() < maintenant;
          const tirage = alea();
          const statut: StatutRdv = passe ? (tirage < 0.82 ? "Honore" : tirage < 0.92 ? "Annule" : "Absent") : tirage < 0.93 ? "Planifie" : "Annule";

          // Pris entre 1 et 10 jours avant, jamais après « maintenant » ni avant la création du dossier.
          let creeLe = debut.getTime() - (1 + Math.floor(alea() * 10)) * 86_400_000 - Math.floor(alea() * 8) * 3_600_000;
          creeLe = Math.min(creeLe, maintenant - 10 * 60_000);
          creeLe = Math.max(creeLe, Date.parse(p.creeLe) + 5 * 60_000);

          const numero = String(generes.length + 1).padStart(3, "0");
          generes.push(
            rdv(`r-${prefixe}${numero}`, jour, heure, p.id, m.id, choisir(MOTIFS_PAR_SPECIALITE[m.specialite] ?? ["Consultation"]), statut, {
              creeLe: new Date(creeLe).toISOString(),
              rappelSms: alea() < 0.85,
              ...(statut === "Annule" ? { motifAnnulation: choisir(MOTIFS_ANNULATION_GENERES), commentaireAnnulation: null } : {}),
            }),
          );
          occupes.add(`${m.id}|${debut.toISOString()}`);
          patientsDuJour.add(`${jour}|${p.id}`);
        }
      }
    }
  }
  return generes;
}

/** Tous les rendez-vous de démonstration, triés par début. */
/**
 * Semaines 49 à 51. Semaine 49 un peu moins chargée que la 50 (AD-Bureau : activité en hausse),
 * semaine 51 en cours de remplissage.
 */
const RDV_GENERES = genererRendezVous(RDV_ECRITS, {
  graine: 20261207,
  du: "2026-11-30",
  au: "2026-12-19",
  prefixe: "g",
  remplissage: (jour) => (jour < JOUR_DEMO ? 0.24 : jour < "2026-12-14" ? 0.25 : 0.2),
  exclus: PATIENTS_NOMS_LONGS,
});

/**
 * Semaines 45 à 48 (novembre), toutes passées : comparaison mensuelle de la vue d'ensemble Admin.
 * Graine distincte : les semaines 49 à 51 ne changent pas. Koffi Ange (p-205) est exclu, pour garder
 * sa « Dernière visite : 12 août 2026 » (M-Bureau).
 */
const RDV_NOVEMBRE = genererRendezVous([...RDV_ECRITS, ...RDV_GENERES], {
  graine: 20261102,
  du: "2026-11-02",
  au: "2026-11-28",
  prefixe: "n",
  remplissage: () => 0.24,
  exclus: new Set(["p-205", ...PATIENTS_NOMS_LONGS]),
});

/**
 * RDV des patients à nom long, en semaine 51 seulement : les semaines 49 et 50 (61 et 69 RDV, comparées
 * sur la vue d'ensemble Admin) ne bougent pas. Ajoutés après la génération, sur des créneaux restés libres,
 * pour ne pas décaler le tirage du générateur.
 */
const RDV_NOMS_LONGS: RendezVous[] = [
  rdv("r-l001", "2026-12-15", "10:00", "p-711", "m-np", "Consultation", "Planifie", { creeLe: "2026-12-04T11:20:00Z" }),
  rdv("r-l002", "2026-12-16", "09:00", "p-711", "m-bf", "Échographie", "Planifie", { creeLe: "2026-12-04T11:24:00Z" }),
  rdv("r-l003", "2026-12-17", "10:00", "p-712", "m-yk", "Bilan tensionnel", "Planifie", { creeLe: "2026-12-03T16:05:00Z" }),
  rdv("r-l004", "2026-12-18", "10:00", "p-712", "m-np", "Résultats d’analyses", "Planifie", { creeLe: "2026-12-03T16:08:00Z" }),
];

export const RDV_DEMO: RendezVous[] = [...RDV_ECRITS, ...RDV_GENERES, ...RDV_NOVEMBRE, ...RDV_NOMS_LONGS].sort(
  (a, b) => a.debut.localeCompare(b.debut) || a.id.localeCompare(b.id),
);

/** Rendez-vous du lundi 7 décembre, tous médecins (vitrine /kit/metier). */
export const RDV_DU_JOUR: RendezVous[] = RDV_DEMO.filter((r) => r.debut.startsWith(JOUR_DEMO));

/** Créneaux de Dr N'Guessan le mardi 8 décembre (pour SlotPicker). */
export function creneauxDemo(date = "2026-12-08"): Creneau[] {
  const pris = new Set(["08:00", "09:00", "09:30", "11:00", "14:00", "15:30", "16:30"]);
  const heures = ["08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30"];
  return heures.map((h) => {
    const debut = new Date(`${date}T${h}:00Z`);
    return { debut: debut.toISOString(), fin: new Date(debut.getTime() + 30 * 60000).toISOString(), disponible: !pris.has(h) };
  });
}

/* ------------------------------------------------------------------ */
/* Sessions (vitrines du kit)                                          */
/* ------------------------------------------------------------------ */

export const SESSIONS: Record<"secretaire" | "medecin" | "admin", Session> = {
  secretaire: { id: "u-ya", nomComplet: "Yapi Adjoua", email: "secretariat@lespalmiers.ci", role: "Secretaire", medecinId: null, theme: "terracotta" },
  medecin: { id: "u-np", nomComplet: "Dr N’Guessan Paul", email: "n.paul@lespalmiers.ci", role: "Medecin", medecinId: "m-np", theme: "terracotta" },
  admin: { id: "u-ks", nomComplet: "Kouadio Serge", email: "s.kouadio@lespalmiers.ci", role: "Admin", medecinId: null, theme: "bleu" },
};

/* ------------------------------------------------------------------ */
/* Comptes (écran Comptes, magasin de démo)                            */
/* ------------------------------------------------------------------ */

/**
 * Comptes de la clinique, sans aucun mot de passe : ceux-ci restent côté serveur
 * (lib/server/comptes-demo.ts), jamais dans ce fichier, que lit aussi la vitrine /kit.
 * Dr Koné Mariam a un mot de passe temporaire (réinitialisé, maquette G-Mobile 06) : parcours de première connexion.
 * Dr Kambiré Désiré n'a pas de compte (maquette G-Mobile 04).
 */
export const COMPTES: Compte[] = (
  [
    ["u-ks", "Kouadio Serge", "s.kouadio@lespalmiers.ci", "Admin", "2026-12-07T08:10:00Z"],
    ["u-ya", "Yapi Adjoua", "secretariat@lespalmiers.ci", "Secretaire", "2026-12-07T07:52:00Z"],
    ["u-tf", "Tanoh Fabienne", "f.tanoh@lespalmiers.ci", "Secretaire", "2026-12-05T08:15:00Z"],
    ["u-rb", "Brou Rachelle", "r.brou@lespalmiers.ci", "Secretaire", "2026-12-04T17:40:00Z"],
    ["u-pa", "Assi Prisca", "p.assi@lespalmiers.ci", "Secretaire", "2026-12-04T12:03:00Z", { actif: false, desactiveLe: "2026-12-07T08:47:00Z" }],
    ["u-np", "Dr N’Guessan Paul", "n.paul@lespalmiers.ci", "Medecin", "2026-12-07T08:02:00Z", { medecinId: "m-np" }],
    ["u-km", "Dr Koné Mariam", "m.kone@lespalmiers.ci", "Medecin", "2026-12-04T09:12:00Z", { medecinId: "m-km", doitChangerMotDePasse: true }],
    ["u-bf", "Dr Bamba Fatou", "f.bamba@lespalmiers.ci", "Medecin", "2026-12-05T10:05:00Z", { medecinId: "m-bf" }],
    ["u-yk", "Dr Yao Kouadio", "k.yao@lespalmiers.ci", "Medecin", "2026-12-07T07:58:00Z", { medecinId: "m-yk" }],
    ["u-ec", "Dr Ehui Clarisse", "c.ehui@lespalmiers.ci", "Medecin", "2026-11-27T16:20:00Z", { medecinId: "m-ec", actif: false, desactiveLe: "2026-11-30T17:00:00Z" }],
  ] as [string, string, string, Compte["role"], string, Partial<Compte>?][]
).map(([id, nomComplet, email, role, derniereConnexion, autres]) => ({
  id,
  nomComplet,
  email,
  role,
  actif: true,
  derniereConnexion,
  desactiveLe: null,
  medecinId: null,
  doitChangerMotDePasse: false,
  version: VERSION_INITIALE,
  ...autres,
}));

/* ------------------------------------------------------------------ */
/* Journal d'audit (lundi 7 décembre au matin)                         */
/* ------------------------------------------------------------------ */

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
    entite: { type: "RendezVous", id: "r-0710", libelle: "Coulibaly Adama · lun. 7 déc. 10h30" },
    poste: "Consultation 3",
  },
  {
    id: "a-415",
    reference: "AUD-20261207-0415",
    date: "2026-12-07T08:53:03Z",
    utilisateur: { id: null, nomComplet: "p.assi@lespalmiers.ci", role: null },
    type: "ConnexionRefusee",
    action: "Connexion refusée",
    entite: { type: "Session", id: null, libelle: "Compte désactivé · 3ᵉ tentative" },
    adresseIp: "10.0.0.31",
  },
  {
    id: "a-424",
    reference: "AUD-20261207-0424",
    date: "2026-12-07T09:14:21Z",
    utilisateur: { id: "u-ya", nomComplet: "Yapi Adjoua", role: "Secretaire" },
    type: "Creation",
    action: "Création de RDV",
    entite: { type: "RendezVous", id: "r-0802", libelle: "Konan Affoué · mar. 8 déc. 10h30" },
    poste: "Accueil 1",
    adresseIp: "10.0.0.24",
  },
  {
    id: "a-423",
    reference: "AUD-20261207-0423",
    date: "2026-12-07T09:06:55Z",
    utilisateur: { id: "u-ya", nomComplet: "Yapi Adjoua", role: "Secretaire" },
    type: "Conflit",
    action: "Conflit de créneau",
    entite: { type: "RendezVous", id: null, libelle: "Mar. 8 déc. 10h00 déjà pris · Dr Kambiré Désiré" },
    poste: "Accueil 1",
    adresseIp: "10.0.0.24",
  },
  {
    id: "a-413",
    reference: "AUD-20261207-0413",
    date: "2026-12-07T08:51:30Z",
    utilisateur: { id: "u-np", nomComplet: "Dr N’Guessan Paul", role: "Medecin" },
    type: "Modification",
    action: "Statut → Honoré",
    entite: { type: "RendezVous", id: "r-0702", libelle: "Bamba Koffi · lun. 7 déc. 08h30" },
    poste: "Consultation 2",
    changements: [{ champ: "statut", libelle: "Statut", avant: "Planifié", apres: "Honoré" }],
  },
  {
    id: "a-412",
    reference: "AUD-20261207-0412",
    date: "2026-12-07T08:47:10Z",
    utilisateur: { id: "u-ks", nomComplet: "Kouadio Serge", role: "Admin" },
    type: "Compte",
    action: "Compte désactivé",
    entite: { type: "Utilisateur", id: "u-pa", libelle: "p.assi@lespalmiers.ci" },
    poste: "Direction",
  },
  {
    id: "a-410",
    reference: "AUD-20261207-0410",
    date: "2026-12-07T08:02:05Z",
    utilisateur: { id: "u-np", nomComplet: "Dr N’Guessan Paul", role: "Medecin" },
    type: "Connexion",
    action: "Connexion",
    entite: { type: "Session", id: null, libelle: "Poste Consultation 2" },
    poste: "Consultation 2",
    adresseIp: "10.0.0.42",
  },
];

/**
 * Journal plus ancien (28 octobre au 5 décembre) : plusieurs jours, plus de 20 actions sur les 7 derniers jours
 * (regroupement par jour, pagination, filtres de période de l'écran Journal). Magasin de démo uniquement :
 * la vitrine /kit garde les 8 entrées du 7 décembre.
 */
const AUTEURS_AUDIT: Record<string, AuditEntry["utilisateur"]> = {
  ks: { id: "u-ks", nomComplet: "Kouadio Serge", role: "Admin" },
  ya: { id: "u-ya", nomComplet: "Yapi Adjoua", role: "Secretaire" },
  tf: { id: "u-tf", nomComplet: "Tanoh Fabienne", role: "Secretaire" },
  rb: { id: "u-rb", nomComplet: "Brou Rachelle", role: "Secretaire" },
  pa: { id: "u-pa", nomComplet: "Assi Prisca", role: "Secretaire" },
  np: { id: "u-np", nomComplet: "Dr N’Guessan Paul", role: "Medecin" },
  km: { id: "u-km", nomComplet: "Dr Koné Mariam", role: "Medecin" },
  bf: { id: "u-bf", nomComplet: "Dr Bamba Fatou", role: "Medecin" },
  yk: { id: "u-yk", nomComplet: "Dr Yao Kouadio", role: "Medecin" },
  ec: { id: "u-ec", nomComplet: "Dr Ehui Clarisse", role: "Medecin" },
};

const POSTES_AUDIT: Record<string, string> = {
  ks: "Direction", ya: "Accueil 1", tf: "Accueil 2", rb: "Accueil 2", pa: "Accueil 1",
  np: "Consultation 2", km: "Consultation 3", bf: "Consultation 4", yk: "Consultation 1", ec: "Consultation 5",
};

type LigneAudit = [
  numero: number,
  date: string,
  auteur: string,
  type: AuditEntry["type"],
  action: string,
  entite: AuditEntry["entite"],
  changements?: AuditEntry["changements"],
];

const rdvAudit = (libelle: string, id: string | null = null): AuditEntry["entite"] => ({ type: "RendezVous", id, libelle });
const sessionAudit = (auteur: string): AuditEntry["entite"] => ({ type: "Session", id: null, libelle: `Poste ${POSTES_AUDIT[auteur]}` });
const statutAudit = (apres: string): AuditEntry["changements"] => [{ champ: "statut", libelle: "Statut", avant: "Planifié", apres }];

const LIGNES_AUDIT_HISTORIQUE: LigneAudit[] = [
  [409, "2026-12-05T17:20:00Z", "ks", "Compte", "Mot de passe réinitialisé", { type: "Utilisateur", id: "u-km", libelle: "m.kone@lespalmiers.ci" }],
  [408, "2026-12-05T11:42:10Z", "tf", "Annulation", "Annulation de RDV", rdvAudit("Diabaté Awa · sam. 5 déc. 11h30")],
  [407, "2026-12-05T10:05:30Z", "bf", "Connexion", "Connexion", sessionAudit("bf")],
  [406, "2026-12-05T09:31:00Z", "tf", "Creation", "Création de RDV", rdvAudit("Ouattara Seydou · mer. 9 déc. 09h00")],
  [405, "2026-12-05T08:15:12Z", "tf", "Connexion", "Connexion", sessionAudit("tf")],
  [404, "2026-12-04T17:38:40Z", "rb", "Modification", "Modification de patient", { type: "Patient", id: "p-087", libelle: "Traoré Ibrahim · n° P-00087" }, [
    { champ: "adresse", libelle: "Adresse", avant: "Cocody Riviera 2, Abidjan", apres: "Cocody Riviera 3, Abidjan" },
  ]],
  [403, "2026-12-04T16:20:00Z", "rb", "Creation", "Création de RDV", rdvAudit("Gnagne Christelle · jeu. 10 déc. 15h00")],
  [402, "2026-12-04T12:03:30Z", "pa", "Connexion", "Connexion", sessionAudit("pa")],
  [401, "2026-12-04T10:47:00Z", "np", "Modification", "Statut → Absent", rdvAudit("Dosso Karim · ven. 4 déc. 10h00"), statutAudit("Absent")],
  [400, "2026-12-04T09:12:00Z", "km", "Connexion", "Connexion", sessionAudit("km")],
  [399, "2026-12-04T08:40:00Z", "ya", "Conflit", "Conflit de créneau", rdvAudit("Lun. 7 déc. 09h30 déjà pris · Dr N’Guessan Paul")],
  [398, "2026-12-03T16:08:00Z", "ya", "Creation", "Création de RDV", rdvAudit("Sylla Mariétou · ven. 11 déc. 08h30")],
  [397, "2026-12-03T14:30:00Z", "ks", "Modification", "Modification de fiche médecin", { type: "Medecin", id: "m-bf", libelle: "Dr Bamba Fatou · Gynécologie" }, [
    { champ: "horaires", libelle: "Horaires", avant: "Lun., mer., ven. 08h–12h", apres: "Lun., mer., ven. 08h–12h et 14h–17h" },
  ]],
  [396, "2026-12-03T11:15:00Z", "yk", "Modification", "Statut → Honoré", rdvAudit("Kacou Jean-Marc · jeu. 3 déc. 11h00"), statutAudit("Honoré")],
  [395, "2026-12-03T08:05:00Z", "ya", "Connexion", "Connexion", sessionAudit("ya")],
  [394, "2026-12-02T15:50:00Z", "tf", "Annulation", "Annulation de RDV", rdvAudit("Koffi Ange · ven. 4 déc. 14h30")],
  [393, "2026-12-02T10:20:00Z", "ya", "Modification", "Modification de patient", { type: "Patient", id: "p-301", libelle: "Ouattara Seydou · n° P-00301" }, [
    { champ: "telephone", libelle: "Téléphone", avant: "+225 07 07 64 88 51", apres: "+225 07 07 64 88 15" },
  ]],
  [392, "2026-12-01T09:45:00Z", "ya", "Creation", "Création de RDV", rdvAudit("Yao Adjoua · mar. 8 déc. 09h00")],
  [391, "2026-12-01T08:30:00Z", "rb", "Connexion", "Connexion", sessionAudit("rb")],
  [390, "2026-11-30T17:00:00Z", "ks", "Compte", "Compte désactivé", { type: "Utilisateur", id: "u-ec", libelle: "c.ehui@lespalmiers.ci" }],
  [389, "2026-11-30T09:10:00Z", "ya", "Annulation", "Annulation de RDV", rdvAudit("Ehui Marcelle · lun. 30 nov. 15h00")],
  [388, "2026-11-27T16:20:00Z", "ec", "Connexion", "Connexion", sessionAudit("ec")],
  [387, "2026-11-20T10:00:00Z", "ks", "Creation", "Création de fiche médecin", { type: "Medecin", id: "m-kd", libelle: "Dr Kambiré Désiré · Ophtalmologie" }],
  [386, "2026-11-12T11:30:00Z", "tf", "Annulation", "Annulation de RDV", rdvAudit("Brou Estelle · ven. 13 nov. 09h30")],
  [385, "2026-10-28T09:00:00Z", "ks", "Compte", "Compte créé", { type: "Utilisateur", id: "u-tf", libelle: "f.tanoh@lespalmiers.ci" }],
];

export const AUDIT_DEMO_HISTORIQUE: AuditEntry[] = LIGNES_AUDIT_HISTORIQUE.map(([numero, date, auteur, type, action, entite, changements]) => ({
  id: `a-${numero}`,
  reference: `AUD-${date.slice(0, 10).replaceAll("-", "")}-0${numero}`,
  date,
  utilisateur: AUTEURS_AUDIT[auteur],
  type,
  action,
  entite,
  poste: POSTES_AUDIT[auteur],
  ...(changements ? { changements } : {}),
}));

/** Une connexion refusée sans compte connu (auteur `null`), le 2 décembre. */
AUDIT_DEMO_HISTORIQUE.push({
  id: "a-384",
  reference: "AUD-20261202-0384",
  date: "2026-12-02T07:59:00Z",
  utilisateur: { id: null, nomComplet: "k.yao@lespalmier.ci", role: null },
  type: "ConnexionRefusee",
  action: "Connexion refusée",
  entite: { type: "Session", id: null, libelle: "Adresse inconnue · 1ʳᵉ tentative" },
  adresseIp: "10.0.0.31",
});

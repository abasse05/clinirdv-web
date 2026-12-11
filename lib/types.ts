/**
 * Types partagés avec l'API .NET 10 de CliniRdv.
 *
 * Conventions attendues côté API :
 * - JSON en camelCase (comportement par défaut de System.Text.Json) ;
 * - énumérations sérialisées en chaînes (JsonStringEnumConverter) ;
 * - dates en ISO 8601 : "2026-12-07" pour une date, "2026-12-07T09:30:00Z" pour un instant ;
 * - téléphones au format E.164 : "+2250708123456" ;
 * - erreurs au format ProblemDetails (RFC 9457).
 */

/* ------------------------------------------------------------------ */
/* Énumérations                                                        */
/* ------------------------------------------------------------------ */

export const STATUTS_RDV = ["Planifie", "Honore", "Annule", "Absent"] as const;
export type StatutRdv = (typeof STATUTS_RDV)[number];

export const STATUT_LIBELLES: Record<StatutRdv, string> = {
  Planifie: "Planifié",
  Honore: "Honoré",
  Annule: "Annulé",
  Absent: "Absent",
};

export const ROLES = ["Secretaire", "Medecin", "Admin"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LIBELLES: Record<Role, string> = {
  Secretaire: "Secrétaire",
  Medecin: "Médecin",
  Admin: "Administrateur",
};

export const THEMES = ["terracotta", "bleu"] as const;
export type Theme = (typeof THEMES)[number];

export const SEXES = ["Femme", "Homme"] as const;
export type Sexe = (typeof SEXES)[number];

/** 1 = lundi … 6 = samedi (la clinique est fermée le dimanche). */
export type JourSemaine = 1 | 2 | 3 | 4 | 5 | 6;

export const MOTIFS_ANNULATION = [
  "DemandePatient",
  "MedecinIndisponible",
  "PatientHospitalise",
  "ErreurSaisie",
  "Autre",
] as const;
export type MotifAnnulation = (typeof MOTIFS_ANNULATION)[number];

export const MOTIF_ANNULATION_LIBELLES: Record<MotifAnnulation, string> = {
  DemandePatient: "Demande du patient",
  MedecinIndisponible: "Médecin indisponible",
  PatientHospitalise: "Patient hospitalisé ailleurs",
  ErreurSaisie: "Erreur de saisie",
  Autre: "Autre motif",
};

export const TYPES_AUDIT = [
  "Connexion",
  "ConnexionRefusee",
  "Creation",
  "Modification",
  "Annulation",
  "Compte",
  "Conflit",
] as const;
export type TypeAudit = (typeof TYPES_AUDIT)[number];

export type TypeEntite = "Patient" | "RendezVous" | "Medecin" | "Utilisateur" | "Session";

/* ------------------------------------------------------------------ */
/* Entités                                                             */
/* ------------------------------------------------------------------ */

export type Patient = {
  id: string;
  /** Numéro de dossier lisible, ex. "P-00412". */
  numeroDossier: string;
  nom: string;
  prenoms: string;
  sexe: Sexe;
  /** Date ISO "1981-03-14". */
  dateNaissance: string;
  /** E.164, ex. "+2250708123456". */
  telephone: string;
  adresse?: string | null;
  creeLe: string;
  creePar?: string | null;
  /**
   * Jeton de concurrence opaque (rowversion). Renvoyé dans `If-Match` lors d'une modification ;
   * périmé → 409 `version-perimee`. Jamais affiché.
   */
  version: string;
};

/** Version allégée renvoyée dans les listes et dans un rendez-vous. */
export type PatientResume = Pick<Patient, "id" | "nom" | "prenoms" | "telephone" | "sexe" | "dateNaissance">;

export type PlageHoraire = {
  jour: JourSemaine;
  /** "08:00" */
  debut: string;
  /** "12:00" */
  fin: string;
};

export type Medecin = {
  id: string;
  nom: string;
  prenoms: string;
  specialite: string;
  actif: boolean;
  /** Motif court quand le médecin est inactif, ex. "En congé" (libellé complet : `libelleInactivite`, lib/medecins.ts). */
  motifInactivite?: string | null;
  /** Date de retour prévue (ISO "2026-12-14"), facultative, seulement si inactif. Purement indicative. */
  dateRetour?: string | null;
  /** Durée d'un créneau en minutes (30 par défaut), parmi `DUREES_CRENEAU`. */
  dureeCreneau: number;
  /** Au plus deux plages par jour ; l'écart entre elles est la pause. */
  horaires: PlageHoraire[];
  utilisateurId?: string | null;
  /** Jeton de concurrence (If-Match / ETag), comme un patient ou un RDV. */
  version: string;
};

/** Durées de créneau proposées (minutes). */
export const DUREES_CRENEAU = [10, 15, 20, 30, 45, 60] as const;

/** Données saisies d'une fiche médecin (création, modification). */
export type DonneesMedecin = Pick<
  Medecin,
  "nom" | "prenoms" | "specialite" | "actif" | "dureeCreneau" | "horaires"
> & { motifInactivite: string | null; dateRetour: string | null };

/**
 * Corps de POST /api/medecins et de PATCH /api/medecins/{id} (fiche complète ; version dans `If-Match`).
 * `rdvConfirmes` : identifiants des RDV « à reprogrammer » que l'Admin a vus et acceptés ; sans eux, une
 * modification qui laisse des RDV planifiés hors des horaires renvoie 409 `rdv-a-reprogrammer`.
 */
export type EnregistrerMedecin = DonneesMedecin & { rdvConfirmes?: string[] };

export type MedecinResume = Pick<Medecin, "id" | "nom" | "prenoms" | "specialite">;

export type RendezVous = {
  id: string;
  patient: PatientResume;
  medecin: MedecinResume;
  /** Instant ISO de début. */
  debut: string;
  /** Instant ISO de fin. */
  fin: string;
  motif: string;
  precisions?: string | null;
  statut: StatutRdv;
  motifAnnulation?: MotifAnnulation | null;
  commentaireAnnulation?: string | null;
  rappelSms: boolean;
  creePar: string;
  creeLe: string;
  /**
   * Instant ISO de l'arrivée du patient en salle d'attente (noté par le secrétariat), sinon absent ou `null`.
   * N'est pas un statut : le RDV reste `Planifie` jusqu'à la consultation.
   */
  arriveLe?: string | null;
  /**
   * Jeton de concurrence (rowversion / xmin PostgreSQL). Toute modification le renvoie dans l'en-tête
   * `If-Match` (voir `enTeteVersion` dans lib/api.ts) ; périmé → 409 `version-perimee`.
   */
  version: string;
};

/** Créneau proposé par GET /api/medecins/{id}/creneaux?date=… */
export type Creneau = {
  debut: string;
  fin: string;
  disponible: boolean;
};

export type Utilisateur = {
  id: string;
  nomComplet: string;
  email: string;
  role: Role;
  actif: boolean;
  derniereConnexion?: string | null;
  /** Instant ISO de la désactivation, si le compte est désactivé. */
  desactiveLe?: string | null;
  /** Fiche médecin rattachée (rôle Médecin uniquement). */
  medecinId?: string | null;
  doitChangerMotDePasse: boolean;
  theme?: Theme | null;
  /** Jeton de concurrence (If-Match / ETag). */
  version: string;
};

/** Compte tel que le voit l'Admin (GET /api/comptes) : jamais de mot de passe ni d'empreinte. */
export type Compte = Omit<Utilisateur, "theme">;

/** Corps de POST /api/comptes. `medecinId` obligatoire pour le rôle Médecin (fiche sans compte). */
export type CreerCompte = { nomComplet: string; email: string; role: Role; medecinId?: string | null };

/** Corps de PATCH /api/comptes/{id} : un seul changement à la fois. Version dans `If-Match`. */
export type ModifierCompte =
  | { role: Role; medecinId?: string | null }
  | { actif: boolean };

/**
 * Réponse de la création et de la réinitialisation : le mot de passe temporaire n'est renvoyé qu'ici,
 * une seule fois ; il n'est ni relu ensuite, ni journalisé.
 */
export type CompteEtMotDePasse = { compte: Compte; motDePasseTemporaire: string };

/**
 * Corps de POST /api/auth/mot-de-passe. `actuel` : obligatoire pour un changement volontaire (écran Compte),
 * ignoré à la première connexion (mot de passe temporaire).
 */
export type ChangerMotDePasse = { actuel?: string; nouveau: string };

/** GET /api/auth/compte : informations du compte connecté (écran Compte). */
export type MonCompte = Pick<Utilisateur, "id" | "nomComplet" | "email" | "role">;

/** Utilisateur connecté, extrait du JWT ou de GET /api/me. */
export type Session = Pick<Utilisateur, "id" | "nomComplet" | "email" | "role" | "medecinId" | "theme">;

/**
 * Ce que le navigateur connaît de l'utilisateur connecté (contexte `useSession()`).
 * Jamais de jeton : celui-ci reste dans un cookie httpOnly lu par le serveur Next.js.
 */
export type SessionUtilisateur = Pick<Session, "id" | "nomComplet" | "role">;

export type ChangementChamp = {
  champ: string;
  libelle: string;
  avant: string | null;
  apres: string | null;
};

export type AuditEntry = {
  id: string;
  /** Référence lisible, ex. "AUD-20261207-0418". */
  reference: string;
  date: string;
  utilisateur: { id: string | null; nomComplet: string; role: Role | null };
  type: TypeAudit;
  /** Libellé de l'action, ex. "Modification de patient". */
  action: string;
  entite: { type: TypeEntite; id: string | null; libelle: string };
  poste?: string | null;
  adresseIp?: string | null;
  /** Présent pour les modifications : valeurs avant / après. */
  changements?: ChangementChamp[];
  /** Champs restés identiques, pour l'affichage complet. */
  champsInchanges?: { libelle: string; valeur: string | null }[];
};

/* ------------------------------------------------------------------ */
/* Requêtes et réponses                                                */
/* ------------------------------------------------------------------ */

export type PageResult<T> = {
  items: T[];
  total: number;
  page: number;
  taillePage: number;
};

/**
 * Corps de POST /api/rendez-vous. `fin` est calculée par le serveur (début + `dureeCreneau` du médecin) ;
 * « Pris par » est l'utilisateur de la session. `rappelSms` est enregistré et journalisé, rien de plus.
 */
export type CreerRendezVous = {
  patientId: string;
  medecinId: string;
  /** Instant ISO du début, ex. "2026-12-08T10:00:00.000Z". */
  debut: string;
  /** 120 caractères au plus (`MOTIF_RDV_MAX`). */
  motif: string;
  /** 250 caractères au plus (`PRECISIONS_RDV_MAX`). */
  precisions?: string | null;
  rappelSms: boolean;
};

/** Corps de PATCH /api/rendez-vous/{id}/creneau (reprogrammation, même médecin). La version passe dans `If-Match`. */
export type ReprogrammerRendezVous = { debut: string };

/** Longueur maximale du motif d'un RDV. */
export const MOTIF_RDV_MAX = 120;
/** Longueur maximale des précisions d'un RDV. */
export const PRECISIONS_RDV_MAX = 250;

/**
 * Corps de POST /api/rendez-vous/{id}/statut. Planifié et Annulé n'y passent pas :
 * l'annulation a sa route (motif obligatoire), le retour à Planifié passe par la restauration.
 */
export type ChangerStatutRdv = { statut: "Honore" | "Absent" };

/**
 * Corps de POST /api/rendez-vous/{id}/annulation. La version attendue passe dans `If-Match`, jamais ici.
 * `prevenirPatient` est enregistré et journalisé ; l'envoi du SMS est fait par l'API, hors de la réponse.
 */
export type AnnulerRendezVous = {
  motif: MotifAnnulation;
  /** 250 caractères au plus. */
  commentaire?: string | null;
  prevenirPatient: boolean;
};

/** Longueur maximale du commentaire d'annulation. */
export const COMMENTAIRE_ANNULATION_MAX = 250;

/** Champs saisis d'un dossier patient (création, modification), dans l'ordre du formulaire. */
export const CHAMPS_PATIENT = ["nom", "prenoms", "sexe", "dateNaissance", "telephone", "adresse"] as const;
export type ChampPatient = (typeof CHAMPS_PATIENT)[number];

export const CHAMP_PATIENT_LIBELLES: Record<ChampPatient, string> = {
  nom: "Nom",
  prenoms: "Prénoms",
  sexe: "Sexe",
  dateNaissance: "Date de naissance",
  telephone: "Téléphone",
  adresse: "Adresse",
};

/** Données d'un dossier patient validées : téléphone en E.164, date ISO, adresse `null` si vide. */
export type DonneesPatient = Pick<Patient, "nom" | "prenoms" | "sexe" | "dateNaissance" | "telephone"> & { adresse: string | null };

/**
 * Corps de POST /api/patients. `doublonsConfirmes` : identifiants des doublons possibles que l'utilisateur
 * a vus et acceptés (« Créer quand même ») ; sans eux, un doublon possible renvoie 409 `doublon-possible`.
 */
export type CreerPatient = DonneesPatient & { doublonsConfirmes?: string[] };

/**
 * Corps de PATCH /api/patients/{id} : seulement les champs modifiés. La version attendue passe dans `If-Match`.
 * `doublonsConfirmes` : comme à la création (« Enregistrer quand même »).
 */
export type ModifierPatient = Partial<DonneesPatient> & { doublonsConfirmes?: string[] };

/** Pourquoi un patient existant est signalé comme doublon possible. */
export const MOTIFS_DOUBLON = ["telephone", "identite"] as const;
export type MotifDoublon = (typeof MOTIFS_DOUBLON)[number];

export const MOTIF_DOUBLON_LIBELLES: Record<MotifDoublon, string> = {
  telephone: "même téléphone",
  identite: "mêmes nom, prénoms et date de naissance",
};

/** Patient existant qui ressemble à celui que l'on crée ou modifie (extension `doublons` d'un 409). */
export type DoublonPatient = Pick<Patient, "id" | "numeroDossier" | "nom" | "prenoms" | "sexe" | "dateNaissance" | "telephone"> & {
  motifs: MotifDoublon[];
};

/** Repère de RDV d'une ligne de la liste des patients (dernier, prochain). */
export type RepereRdv = { rendezVousId: string; debut: string; statut: StatutRdv };

/** Ligne de la liste des patients : le dossier, le dernier RDV passé (non annulé) et le prochain RDV planifié. */
export type PatientListe = Patient & { dernierRdv: RepereRdv | null; prochainRdv: RepereRdv | null };

/**
 * Page de GET /api/patients?q=&page=&taille= : `total` = patients qui correspondent à la recherche ;
 * `totalDossiers` et `nouveauxCeMois` = tout le périmètre de l'appelant, sans la recherche.
 */
export type PagePatients = PageResult<PatientListe> & { totalDossiers: number; nouveauxCeMois: number };

/**
 * Historique d'un patient (GET /api/patients/{id}/historique). Pour un médecin : ses seuls RDV avec ce patient.
 */
export type HistoriquePatient = {
  patient: PatientResume;
  /** Dernier RDV honoré commencé avant maintenant, dans le périmètre de l'appelant ; sinon `null`. */
  derniereVisite: { rendezVousId: string; debut: string; medecin: MedecinResume } | null;
  /** RDV du patient, du plus récent au plus ancien (`taille` de 1 à 50, 20 par défaut). */
  rendezVous: RendezVous[];
};

/**
 * Activité de la clinique sur une période (GET /api/statistiques/activite?periode=…&date=…, Admin).
 * Les jours sont des dates ISO "2026-12-07" (fuseau d'Abidjan), bornes incluses.
 * Définitions des indicateurs : docs/api/regles-statistiques.md.
 */
export type StatistiquesActivite = {
  du: string;
  au: string;
  /** Nombre de RDV de la période, tous statuts confondus. */
  total: number;
  parStatut: Record<StatutRdv, number>;
  /** RDV encore « Planifie » dont le début est passé (statut à renseigner) ; les autres Planifiés sont « à venir ». */
  aRenseigner: number;
  /**
   * Période de comparaison (« +9 % vs semaine 49 ») : mois civil précédent pour un mois complet,
   * sinon la même période décalée d'un nombre entier de semaines (mêmes jours ouvrés).
   */
  periodePrecedente: { du: string; au: string; total: number };
  /** Un élément par jour d'ouverture de la période (dimanches exclus). */
  parJour: { jour: string; total: number }[];
  /**
   * Période d'un seul jour : un élément par tranche d'une heure ("08:00" = de 08h00 à 08h59), de 08h à 16h,
   * élargie si un RDV tombe en dehors. `null` pour une période de plusieurs jours.
   */
  parHeure: { heure: string; total: number }[] | null;
  /** Tous les médecins, du plus chargé au moins chargé. */
  parMedecin: { medecin: MedecinResume; total: number; annules: number }[];
  medecins: { actifs: number; total: number; inactifs: { medecin: MedecinResume; motif: string | null }[] };
  /** Dossiers patients créés pendant la période. */
  nouveauxPatients: number;
};

/**
 * Valeurs de `ProblemDetails.type` propres à CliniRdv, pour distinguer les 409 :
 * - `versionPerimee` : la version envoyée dans `If-Match` ne correspond plus (modifié sur un autre poste) ;
 * - `etatIncompatible` : l'action n'est pas permise dans l'état actuel (RDV annulé, déjà arrivé…) ;
 * - `doublonPossible` : un patient existant a le même téléphone, ou les mêmes nom, prénoms et date de naissance
 *   (extension `doublons`) ; à confirmer par `doublonsConfirmes`.
 * - `creneauPris` (409) : le créneau demandé est occupé ; `creneauxProposes` = les 3 prochains créneaux libres
 *   du même médecin ;
 * - `patientIndisponible` (409) : le patient a déjà un RDV qui chevauche ce créneau (même avec un autre médecin) ;
 * - `creneauInvalide` (422) : le créneau ne peut pas être réservé (passé, dimanche, hors horaires, au-delà de 90 jours,
 *   médecin inactif), avec `raison`.
 * Sinon `type` vaut "about:blank".
 */
export const TYPES_PROBLEME = {
  versionPerimee: "urn:clinirdv:probleme:version-perimee",
  etatIncompatible: "urn:clinirdv:probleme:etat-incompatible",
  doublonPossible: "urn:clinirdv:probleme:doublon-possible",
  creneauPris: "urn:clinirdv:probleme:creneau-pris",
  patientIndisponible: "urn:clinirdv:probleme:patient-indisponible",
  creneauInvalide: "urn:clinirdv:probleme:creneau-invalide",
  /** 409 : des RDV planifiés à venir sortiraient des horaires (extension `rendezVous`), à confirmer par `rdvConfirmes`. */
  rdvAReprogrammer: "urn:clinirdv:probleme:rdv-a-reprogrammer",
  /** 409 : protection d'un compte (soi-même, dernier Admin actif), avec `raison`. */
  compteProtege: "urn:clinirdv:probleme:compte-protege",
  /** 409 : adresse e-mail déjà utilisée par un autre compte (sans tenir compte de la casse). */
  emailPris: "urn:clinirdv:probleme:email-pris",
  /** 403 : mot de passe temporaire à changer avant toute autre action. */
  motDePasseAChanger: "urn:clinirdv:probleme:mot-de-passe-a-changer",
} as const;

/** Raison d'un 409 `compte-protege` (lib/comptes.ts). */
export const RAISONS_PROTECTION_COMPTE = [
  "soi-meme-desactivation",
  "soi-meme-role",
  "soi-meme-reinitialisation",
  "dernier-admin",
] as const;
export type RaisonProtectionCompte = (typeof RAISONS_PROTECTION_COMPTE)[number];

/** RDV signalé « à reprogrammer » (hors des nouveaux horaires, ou médecin désactivé). */
export type RdvAReprogrammer = Pick<RendezVous, "id" | "debut" | "fin" | "motif"> & {
  patient: Pick<PatientResume, "id" | "nom" | "prenoms" | "telephone">;
  medecin: Pick<MedecinResume, "id">;
};

/**
 * Raison stable d'un refus 409 `etat-incompatible` ou 422 `creneau-invalide` (extension `raison` du ProblemDetails),
 * pour les tests et le support ; le `detail` porte la phrase à afficher.
 * Règles : lib/regles-rdv.ts, lib/regles-creneau.ts et docs/api/regles-rendez-vous.md (§ 7 à 13).
 */
export const RAISONS_REFUS = [
  // Statut, annulation
  "statut-non-planifie",
  "pas-commence",
  "patient-arrive",
  "rdv-termine",
  // Restauration
  "aucun-changement",
  "restauration-autre-auteur",
  "restauration-expiree",
  "creneau-repris",
  // Arrivée en salle d'attente
  "pas-aujourdhui",
  "deja-arrive",
  "non-arrive",
  // Reprogrammation (409 etat-incompatible)
  "rdv-commence",
  // Créneau demandé (422 creneau-invalide), création et reprogrammation
  "medecin-inactif",
  "creneau-passe",
  "creneau-dimanche",
  "creneau-trop-loin",
  "creneau-hors-horaires",
  "creneau-identique",
] as const;
export type RaisonRefus = (typeof RAISONS_REFUS)[number];

/**
 * Erreur ProblemDetails renvoyée par l'API.
 * Pour un créneau déjà pris : status 409 et `creneauxProposes` renseigné.
 */
export type ProblemDetails = {
  type?: string;
  title: string;
  status: number;
  detail?: string;
  /** Avec `type` = `etat-incompatible`, `creneau-invalide` ou `compte-protege` : la règle qui refuse l'action. */
  raison?: RaisonRefus | RaisonProtectionCompte;
  /** Erreurs de validation par champ (status 400). */
  errors?: Record<string, string[]>;
  /** Avec `type` = `creneau-pris` : les 3 prochains créneaux libres du même médecin (`disponible` vaut vrai). */
  creneauxProposes?: Creneau[];
  /** Avec `type` = `doublon-possible` : les patients existants qui ressemblent à la saisie. */
  doublons?: DoublonPatient[];
  /** Avec `type` = `rdv-a-reprogrammer` : les RDV planifiés à venir concernés. */
  rendezVous?: RdvAReprogrammer[];
};

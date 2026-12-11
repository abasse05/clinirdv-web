import { formatJourCourt, formatPlage, nomMedecin } from "@/lib/format";
import { lireDemandeRdv } from "@/lib/prise-rdv";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { delaiDemo } from "@/lib/server/demo/delai";
import { perimetreRendezVous } from "@/lib/server/demo/droits";
import { creerRendezVous, lireMedecins, lirePatientParId, lireRendezVous } from "@/lib/server/demo/magasin";
import { maintenantServeur } from "@/lib/server/horloge";
import { etag, lireCorpsJson, lirePlage, probleme, protegerRoute, reponseJson } from "@/lib/server/http";
import { relayerVersApi } from "@/lib/server/relais-api";
import { ROLES_PRISE_RDV, controlerCreneauDemo, demandeInvalide, journaliserRdv } from "@/lib/server/rendez-vous";

const PLAGE_MAX_JOURS = 31;
const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * GET /api/rendez-vous?du=AAAA-MM-JJ&au=AAAA-MM-JJ[&medecinId=…] → RendezVous[] triés par début.
 * Tous les rôles. Médecin : uniquement ses propres RDV ; `medecinId` d'un confrère → 403.
 * 400 : dates absentes ou invalides, du > au, plus de 31 jours, medecinId mal formé. 401 sans session.
 * Règles côté API .NET : docs/api/regles-rendez-vous.md.
 */
export async function GET(request: Request) {
  const garde = await protegerRoute(request);
  if (garde instanceof Response) return garde;

  const params = new URL(request.url).searchParams;
  const plage = lirePlage(params, PLAGE_MAX_JOURS);
  if (plage instanceof Response) return plage;
  const medecinId = params.get("medecinId");
  if (medecinId !== null && !RE_ID.test(medecinId)) {
    return probleme(400, "Requête invalide", "Identifiant de médecin invalide.");
  }

  if (!modeDemoActif()) {
    const amont = new URLSearchParams({ du: plage.du, au: plage.au, ...(medecinId ? { medecinId } : {}) });
    return relayerVersApi(request, `/rendez-vous?${amont}`);
  }

  await delaiDemo();
  const perimetre = perimetreRendezVous(garde, medecinId);
  if (perimetre instanceof Response) return perimetre;
  return reponseJson(lireRendezVous({ ...plage, medecinId: perimetre.medecinId }));
}

/**
 * POST /api/rendez-vous   { patientId, medecinId, debut, motif, precisions?, rappelSms }   (CreerRendezVous)
 * Prise de RDV : Secrétaire et Admin. `fin` = début + `dureeCreneau` du médecin ; « Pris par » = l'utilisateur de la session.
 * `rappelSms` est enregistré et journalisé ; aucun SMS n'est envoyé ici (l'API le fera, en différé).
 * 201 : le RendezVous créé, en-têtes `ETag` et `Location`. 400 (corps, patient ou médecin inconnu), 401, 403.
 * 422 `creneau-invalide` avec `raison` ; 409 `creneau-pris` avec `creneauxProposes` ; 409 `patient-indisponible`.
 * Règles côté API .NET : docs/api/regles-rendez-vous.md (§ 12).
 */
export async function POST(request: Request) {
  const session = await protegerRoute(request, { roles: ROLES_PRISE_RDV });
  if (session instanceof Response) return session;

  // Corps lu sur une copie : la requête d'origine reste intacte pour le relais.
  const corps = await lireCorpsJson(request.clone());
  if (corps instanceof Response) return corps;
  const lecture = lireDemandeRdv(corps);
  if (!lecture.ok) return demandeInvalide(lecture.erreurs);

  if (!modeDemoActif()) return relayerVersApi(request, "/rendez-vous");

  await delaiDemo();
  const demande = lecture.valeur;
  const patient = lirePatientParId(demande.patientId);
  if (!patient) return demandeInvalide({ patientId: "Ce patient n’existe pas." });
  const medecin = lireMedecins().find((m) => m.id === demande.medecinId);
  if (!medecin) return demandeInvalide({ medecinId: "Ce médecin n’existe pas." });

  const maintenant = maintenantServeur();
  const controle = controlerCreneauDemo(session, maintenant, { medecin, patientId: patient.id, debut: demande.debut });
  if (controle instanceof Response) return controle;

  const rdv = creerRendezVous(demande, { patient, medecin, fin: controle.fin, auteur: session.nomComplet, maintenant });
  journaliserRdv(session, maintenant, rdv, "Creation", "Création de RDV", [
    { champ: "creneau", libelle: "Créneau", avant: null, apres: `${formatJourCourt(rdv.debut)} ${formatPlage(rdv.debut, rdv.fin)}` },
    { champ: "medecin", libelle: "Médecin", avant: null, apres: `${nomMedecin(medecin)} · ${medecin.specialite}` },
    { champ: "motif", libelle: "Motif", avant: null, apres: rdv.motif },
    { champ: "precisions", libelle: "Précisions", avant: null, apres: rdv.precisions ?? null },
    { champ: "rappelSms", libelle: "Rappel SMS demandé", avant: null, apres: rdv.rappelSms ? "Oui" : "Non" },
  ]);
  return reponseJson(rdv, 201, { ETag: etag(rdv.version), Location: `/api/rendez-vous/${rdv.id}` });
}

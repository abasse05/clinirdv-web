import { jourIso, plageMois } from "@/lib/horloge";
import { RECHERCHE_MAX, comparerPatients, correspondRecherche, detecterDoublons, diffPatient, doublonsConfirmes, lireDoublonsConfirmes, reperesRdv, validerPatient } from "@/lib/patients";
import { modeDemoActif } from "@/lib/server/comptes-demo";
import { delaiDemo } from "@/lib/server/demo/delai";
import { accesRefuse, medecinDeSession } from "@/lib/server/demo/droits";
import { creerPatient, lirePatients, lireTousRendezVous } from "@/lib/server/demo/magasin";
import { maintenantServeur } from "@/lib/server/horloge";
import { etag, lireCorpsJson, probleme, protegerRoute, reponseJson } from "@/lib/server/http";
import { ROLES_EDITION_PATIENT, doublonPossible, journaliserPatient, saisieInvalide } from "@/lib/server/patients";
import { relayerVersApi } from "@/lib/server/relais-api";
import type { PagePatients, RendezVous } from "@/lib/types";

const TAILLE_DEFAUT = 20;
const TAILLE_MAX = 50;

/** Entier de `min` à `max` lu dans l'URL (`defaut` si absent), ou `null` si invalide. */
function entier(brut: string | null, defaut: number, min: number, max: number): number | null {
  if (brut === null) return defaut;
  if (!/^\d{1,6}$/.test(brut)) return null;
  const n = Number(brut);
  return n >= min && n <= max ? n : null;
}

/**
 * GET /api/patients[?q=&page=1&taille=20] → PagePatients : patients triés par nom, puis prénoms.
 * `q` : recherche instantanée par nom ou prénoms (début de mot, sans accent) ou par chiffres du téléphone.
 * Tous les rôles. Médecin : seulement les patients qui ont au moins un RDV avec lui, et ses seuls RDV
 * pour le dernier et le prochain RDV. 400 : q de plus de 100 caractères, page ou taille invalide. 401.
 * Lecture non journalisée. Règles côté API .NET : docs/api/regles-patients.md (§ 1).
 */
export async function GET(request: Request) {
  const garde = await protegerRoute(request);
  if (garde instanceof Response) return garde;

  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim();
  if (q.length > RECHERCHE_MAX) return probleme(400, "Requête invalide", `La recherche dépasse ${RECHERCHE_MAX} caractères.`);
  const page = entier(params.get("page"), 1, 1, 100_000);
  const taille = entier(params.get("taille"), TAILLE_DEFAUT, 1, TAILLE_MAX);
  if (page === null) return probleme(400, "Requête invalide", "« page » doit être un entier à partir de 1.");
  if (taille === null) return probleme(400, "Requête invalide", `« taille » doit être un entier de 1 à ${TAILLE_MAX}.`);

  if (!modeDemoActif()) {
    const amont = new URLSearchParams({ ...(q ? { q } : {}), page: String(page), taille: String(taille) });
    return relayerVersApi(request, `/patients?${amont}`);
  }

  await delaiDemo();
  let medecinId: string | null = null;
  if (garde.role === "Medecin") {
    const moi = medecinDeSession(garde);
    if (!moi) return accesRefuse();
    medecinId = moi.id;
  }
  const rdvsParPatient = new Map<string, RendezVous[]>();
  for (const r of lireTousRendezVous(medecinId)) {
    rdvsParPatient.set(r.patient.id, [...(rdvsParPatient.get(r.patient.id) ?? []), r]);
  }
  const perimetre = lirePatients().filter((p) => !medecinId || rdvsParPatient.has(p.id));
  const maintenant = maintenantServeur();
  const mois = plageMois(jourIso(maintenant));
  const nouveauxCeMois = perimetre.filter((p) => {
    const jour = jourIso(new Date(p.creeLe));
    return jour >= mois.du && jour <= mois.au;
  }).length;
  const trouves = perimetre.filter((p) => correspondRecherche(p, q)).sort(comparerPatients);

  const resultat: PagePatients = {
    items: trouves.slice((page - 1) * taille, page * taille).map((p) => ({ ...p, ...reperesRdv(rdvsParPatient.get(p.id) ?? [], maintenant) })),
    total: trouves.length,
    page,
    taillePage: taille,
    totalDossiers: perimetre.length,
    nouveauxCeMois,
  };
  return reponseJson(resultat);
}

/**
 * POST /api/patients   CreerPatient { nom, prenoms, sexe, dateNaissance, telephone, adresse?, doublonsConfirmes? }
 * Secrétaire, Admin. 201 : le Patient créé, en-têtes `ETag` et `Location`.
 * 400 : corps invalide, `errors` par champ (téléphone de 10 chiffres exactement, préfixes 01, 05, 07, 21, 25, 27).
 * 401, 403 (rôle, origine). 409 `doublon-possible` avec `doublons`, sauf si `doublonsConfirmes` les couvre tous ;
 * la confirmation est inscrite au journal. Règles côté API .NET : docs/api/regles-patients.md (§ 3 et 4).
 */
export async function POST(request: Request) {
  const garde = await protegerRoute(request, { roles: ROLES_EDITION_PATIENT });
  if (garde instanceof Response) return garde;

  // Corps lu sur une copie : la requête d'origine reste intacte pour le relais.
  const corps = await lireCorpsJson(request.clone());
  if (corps instanceof Response) return corps;
  const confirmes = lireDoublonsConfirmes(corps.doublonsConfirmes);
  if (confirmes === null) return probleme(400, "Requête invalide", "« doublonsConfirmes » doit être une liste d’identifiants de patients.");
  const maintenant = maintenantServeur();
  const saisie = validerPatient(corps, maintenant);
  if (!saisie.ok) return saisieInvalide(saisie.erreurs);

  if (!modeDemoActif()) return relayerVersApi(request, "/patients");

  await delaiDemo();
  const doublons = detecterDoublons(saisie.donnees, lirePatients());
  if (!doublonsConfirmes(doublons, confirmes)) return doublonPossible(doublons);

  const patient = creerPatient(saisie.donnees, garde.nomComplet, maintenant);
  journaliserPatient(garde, maintenant, patient, "Creation", diffPatient(null, saisie.donnees).changements, [], doublons);
  return reponseJson(patient, 201, { ETag: etag(patient.version), Location: `/api/patients/${patient.id}` });
}

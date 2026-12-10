# Rendez-vous — règles pour l’API .NET

Cahier des charges des rendez-vous, tiré des tableaux de bord (étape 4) : lecture, convention des modifications (§ 6), arrivée en salle d’attente (§ 7), statut Honoré / Absent (§ 8), annulation (§ 9), restauration (§ 10) et corrections à venir (§ 11). La création et la reprogrammation seront ajoutées avec leurs écrans, en suivant le § 6.

## Contexte

- Le navigateur appelle la route BFF `GET /api/rendez-vous` de Next.js. Après `protegerRoute` et la validation des paramètres, celle-ci relaie vers l’API (`lib/server/relais-api.ts`) avec `Authorization: Bearer`.
- En mode démo (`AUTH_MODE=demo`), la même route lit le magasin en mémoire (`lib/server/demo/`), qui applique déjà les règles ci-dessous.
- JSON en camelCase, énumérations en chaînes (`Planifie`, `Honore`, `Annule`, `Absent`), erreurs en `ProblemDetails`.
- Fuseau de référence : `Africa/Abidjan` (UTC+0, sans heure d’été). Les instants sont en ISO 8601 UTC, les jours en `AAAA-MM-JJ`.

## Règles

### 1. Liste sur une période

`GET /rendez-vous?du=AAAA-MM-JJ&au=AAAA-MM-JJ[&medecinId=…]`

- **200** : `RendezVous[]` (voir `lib/types.ts`), avec `patient` (`PatientResume`), `medecin` (`MedecinResume`) et `version`.
- Un RDV appartient à la période si son **début** tombe entre `du` et `au` **inclus**, en heure d’Abidjan.
- Tri : par `debut` croissant, puis par `id` (ordre stable entre deux appels).
- Tous les statuts sont renvoyés, y compris `Annule` (avec `motifAnnulation` et `commentaireAnnulation`) : les tableaux de bord comptent les annulations du jour.

### 2. Validation (400)

- `du` et `au` obligatoires, au format `AAAA-MM-JJ` et existants au calendrier.
- `du ≤ au`.
- **31 jours au plus** (une vue mois). Au-delà : 400. Le BFF refuse déjà ces cas avant de relayer.
- `medecinId` facultatif, identifiant bien formé.

### 3. Droits par rôle

- **Secrétaire, Admin** : tous les médecins. `medecinId` filtre sur un médecin.
- **Médecin** : uniquement **ses propres** RDV.
  - Son identifiant de médecin se déduit du **jeton** (compte utilisateur rattaché à la fiche médecin), **jamais** d’un paramètre de la requête.
  - Sans `medecinId`, la liste est filtrée sur lui.
  - Un `medecinId` différent du sien → **403**, et non une liste vide : le front affiche « accès refusé ».
  - Un compte médecin non rattaché à une fiche → **403**.
- Sans jeton valide → **401**.

### 4. Données exposées

- Le `PatientResume` d’un RDV suffit aux listes : pas d’adresse ni d’antécédents.
- `version` est le jeton de concurrence (`xmin` PostgreSQL ou `rowversion`) : il sera exigé par les modifications et donnera **409** s’il est périmé.
- `creePar` est un nom d’affichage, pas un identifiant de compte.

### 5. Journal d’audit

- La lecture d’une liste n’est pas journalisée. Les tentatives refusées (403) peuvent l’être, sans donnée patient.

### 6. Concurrence et mutations (convention)

**Règle de toutes les modifications d’une ressource versionnée** (RDV et dossiers patients aujourd’hui, voir aussi `regles-patients.md` ; médecins et comptes ensuite) : arrivée, changement de statut, annulation, reprogrammation, modification.

- **La version attendue voyage dans l’en-tête `If-Match`**, sous forme d’ETag fort entre guillemets : `If-Match: "AAAAAAAAB9E="`. Elle ne figure **jamais** dans le corps (`AnnulerRendezVous.version` sera retiré à l’écran d’annulation).
- **Les réponses de succès portent l’en-tête `ETag`** avec la nouvelle version (`ETag: "AAAAAAAAB+A="`), en plus du champ `version` du JSON.
- **400** si `If-Match` est absent, faible (`W/"…"`), vaut `*`, contient plusieurs valeurs ou est mal formé. Le BFF le vérifie déjà avant de relayer (`lireIfMatch`, `lib/server/http.ts`).
- **Ordre des contrôles** :
  1. 401/403 (jeton, rôle ; Origin côté BFF) ;
  2. 400 (identifiant, `If-Match`, corps) ;
  3. 404 ;
  4. **403 périmètre** : un médecin sur le RDV d’un confrère (il faut avoir trouvé le RDV pour le savoir) ;
  5. **409 version périmée** ;
  6. 409 état incompatible ;
  7. modification.

  `If-Match` est une précondition : une version périmée l’emporte sur les règles métier.
- **Version périmée → 409**, et non 412 :
  - le contrat existant et le front (`ApiError.conflit`, `messageErreur`, absence de nouvelle tentative) traitent déjà le conflit de version en 409 ;
  - le geste attendu est le même que pour les autres conflits : recharger, puis montrer ce qui a changé ; un 412 ajouterait un second chemin d’erreur sans bénéfice pour l’utilisateur ;
  - RFC 9110 recommande 412 pour un `If-Match` qui échoue : pour rester explicite, le ProblemDetails porte un `type` dédié.
- **Types de ProblemDetails** (`TYPES_PROBLEME`, `lib/types.ts`) pour distinguer les 409 :

| Cas | `status` | `type` |
|---|---|---|
| Version périmée (modifié sur un autre poste) | 409 | `urn:clinirdv:probleme:version-perimee` |
| Action impossible dans l’état actuel (RDV annulé, déjà arrivé…) | 409 | `urn:clinirdv:probleme:etat-incompatible`, avec l’extension `raison` |
| Créneau déjà pris (création, reprogrammation) | 409 | `about:blank`, avec `creneauxProposes` |

- **Extension `raison`** (409 `etat-incompatible` uniquement) : code stable de la règle qui refuse l’action, pour les tests et le support. Valeurs : `RAISONS_REFUS` dans `lib/types.ts`, détaillées aux § 7 à 10. Le front affiche le `detail` et ne dépend pas de `raison`.

  ```json
  { "type": "urn:clinirdv:probleme:etat-incompatible", "title": "Action impossible", "status": 409,
    "detail": "Ce rendez-vous n’a pas encore commencé.", "raison": "pas-commence" }
  ```
- Le `detail` est une phrase française prête à afficher, **sans donnée patient** (pas de nom dans un message d’erreur). Les phrases de référence sont dans `MESSAGES_REFUS` (`lib/regles-rdv.ts`).
- Chaque modification réussie est journalisée (`regles-audit.md`, § 3) : auteur, action, entité (« Nom Prénoms · lun. 7 déc. 09h30 »), changements avant / après.

### 7. Arrivée en salle d’attente

Le secrétariat note qu’un patient est arrivé. **Ce n’est pas un statut** : le RDV reste `Planifie` jusqu’à la consultation, et `arriveLe` (instant ISO, `null` sinon) porte l’information.

```
POST   /rendez-vous/{id}/arrivee      If-Match: "<version>"     (aucun corps)
DELETE /rendez-vous/{id}/arrivee      If-Match: "<version>"     (aucun corps)
```

- **POST** : `arriveLe` = instant du serveur. **DELETE** : `arriveLe` = `null` (bouton « Annuler » du toast, erreur de saisie).
- **200** : le `RendezVous` complet, nouvelle `version`, en-tête `ETag`.
- **Droits** : **Secrétaire, Admin**. Médecin → **403**. Sans jeton → **401**.
- **400** : `id` mal formé, `If-Match` absent ou invalide (§ 6). **404** : RDV inconnu.
- **409 `version-perimee`** : la version ne correspond plus.
- **409 `etat-incompatible`** (`raison`) :
  - statut différent de `Planifie` (honoré, annulé, absent) : `statut-non-planifie` ;
  - RDV d’un autre jour que le jour courant (heure d’Abidjan) : `pas-aujourdhui` ;
  - POST alors que `arriveLe` est déjà renseigné : `deja-arrive` ; DELETE alors qu’il est `null` : `non-arrive`.
- **Journal** : type `Modification`, action « Arrivée du patient » ou « Arrivée annulée », changement `arriveLe` (libellé « Arrivée », heures avant / après au format `09h20`).
- Un changement de statut ultérieur (Honoré, Absent, Annulé) **ne modifie pas** `arriveLe` : l’heure d’arrivée reste consultable.

### 8. Statut Honoré ou Absent

```
POST /rendez-vous/{id}/statut      If-Match: "<version>"      { "statut": "Honore" | "Absent" }
```

- **Droits** : **Médecin** sur **ses propres** RDV (périmètre déduit du jeton ; RDV d’un confrère → **403**), **Secrétaire**, **Admin**. Sans jeton → **401**.
- **400** : `id` mal formé, `If-Match` absent ou invalide, corps non JSON, `statut` absent ou différent de `Honore` / `Absent` (une annulation passe par le § 9, un retour à `Planifie` par le § 10). **404** : RDV inconnu.
- **200** : le `RendezVous` complet, nouvelle `version`, en-tête `ETag`. `arriveLe` n’est pas modifié.
- **409 `version-perimee`**, puis **409 `etat-incompatible`** (« maintenant » = horloge du serveur, heure d’Abidjan) :

| Cible | Permise si | `raison` sinon |
|---|---|---|
| `Honore` | statut `Planifie` **et** (le RDV a commencé : `debut ≤ maintenant`, **ou** le patient est en salle d’attente : `arriveLe` renseigné, la consultation pouvant commencer plus tôt) | `statut-non-planifie`, `pas-commence` |
| `Absent` | statut `Planifie` **et** `debut ≤ maintenant` **et** `arriveLe` vide (un patient arrivé n’est pas absent) | `statut-non-planifie`, `pas-commence`, `patient-arrive` |

- Pas de borne basse de date : un RDV resté `Planifie` la veille peut encore être régularisé.
- **Journal** : type `Modification`, action « Statut → Honoré » ou « Statut → Absent », changement `statut` (libellé « Statut », « Planifié » → « Honoré »).
- L’API **mémorise ce changement** (auteur, instant, statut et motif d’annulation d’avant, version obtenue) pour la restauration (§ 10).

### 9. Annulation

```
POST /rendez-vous/{id}/annulation      If-Match: "<version>"
{ "motif": "DemandePatient", "commentaire": "Le patient rappellera.", "prevenirPatient": true }
```

- **Droits** : comme le § 8 (Médecin sur ses RDV, Secrétaire, Admin).
- **400** :
  - `motif` absent ou hors liste (`DemandePatient`, `MedecinIndisponible`, `PatientHospitalise`, `ErreurSaisie`, `Autre`) : **le motif est obligatoire** ;
  - `commentaire` facultatif : texte de **250 caractères au plus** après suppression des espaces de début et de fin ; vide → `null` ;
  - `prevenirPatient` facultatif, booléen (`false` par défaut).
- **200** : le `RendezVous`, `statut` = `Annule`, `motifAnnulation` et `commentaireAnnulation` renseignés, nouvelle `version`, en-tête `ETag`.
- **409 `etat-incompatible`** :

| Permise si | `raison` sinon |
|---|---|
| statut `Planifie` | `statut-non-planifie` |
| RDV pas terminé : `fin > maintenant` (un RDV passé est honoré ou absent, pas annulé) | `rdv-termine` |
| patient pas en salle d’attente : `arriveLe` vide. **Annuler d’abord l’arrivée** (§ 7, DELETE), puis le RDV | `patient-arrive` |

- **SMS au patient** : `prevenirPatient` est **enregistré et journalisé**, rien de plus dans la réponse. L’envoi réel est fait par l’API **de façon asynchrone** (file d’attente), **sans bloquer ni retarder la réponse** ; un échec d’envoi n’annule pas l’annulation. En démo, aucun SMS n’est envoyé, et l’interface n’annonce jamais qu’un SMS est parti.
- **Journal** : type `Annulation`, action « Annulation du RDV », changements « Statut » (→ « Annulé »), « Motif d’annulation » (libellé), « Commentaire », « SMS au patient demandé » (« Oui » / « Non »).
- Comme au § 8, l’API mémorise ce changement pour la restauration.

### 10. Restauration (« Annuler » du toast)

```
POST /rendez-vous/{id}/restauration      If-Match: "<version renvoyée par le changement>"      (aucun corps)
```

Le toast de succès d’un changement de statut (§ 8, § 9) propose « Annuler » pendant 6 secondes. Cette route remet le RDV dans l’état d’avant **le dernier changement de statut** : `statut` (`Planifie`), `motifAnnulation` et `commentaireAnnulation` d’avant (`null`). `arriveLe` n’est pas modifié.

- **Droits** : comme le § 8. **400** : `id`, `If-Match`. **404**.
- **200** : le `RendezVous` restauré, nouvelle `version`, en-tête `ETag`.
- **409 `version-perimee`** : le RDV a changé depuis (y compris un autre changement de statut).
- **409 `etat-incompatible`**, dans cet ordre :

| Règle | `raison` |
|---|---|
| un changement de statut mémorisé existe, le RDV n’est pas `Planifie`, et rien n’a changé depuis | `aucun-changement` |
| **seul l’auteur** du changement (même compte) peut le restaurer | `restauration-autre-auteur` |
| dans les **5 minutes** qui suivent le changement, mesurées en **temps réel** par le serveur (indépendamment de l’horloge figée de la démo) : la marge couvre le réseau et une courte coupure | `restauration-expiree` |
| pour une annulation : le créneau n’a pas été repris entre-temps par un autre RDV non annulé du même médecin au même instant | `creneau-repris` |

- **Une seule restauration par changement** : le changement mémorisé est oublié ; une deuxième demande donne `aucun-changement`.
- **Journal** : type `Modification`, action « Changement de statut annulé », changement « Statut » (« Honoré » → « Planifié ») ; pour une annulation, aussi « Motif d’annulation » et « Commentaire » (→ vides).

### 11. Corrections (besoin futur, hors périmètre actuel)

Au-delà du délai de restauration, une erreur de statut (patient marqué absent alors qu’il a été vu, RDV honoré par erreur…) devra pouvoir être corrigée :

- **réservé à l’Admin** ;
- **de n’importe quel statut vers n’importe quel autre** (y compris vers `Planifie`), sans les règles d’horaire des § 8 et 9 ;
- **justification obligatoire** (texte libre), conservée avec la correction ;
- **journalisée** avec l’avant / après de chaque champ modifié (statut, motif et commentaire d’annulation) et la justification ;
- `If-Match` obligatoire, comme toute modification (§ 6).

Ni route, ni écran pour l’instant : à concevoir avec l’écran de gestion (G-*) ou le journal (J-*).

## Côté front

- Lecture : `listerRendezVous({ du, au, medecinId })` (`lib/services/rendez-vous.ts`), requête `requetes.rendezVous(...)` (`lib/query/requetes.ts`).
- Arrivée : `marquerArrivee(id, version)` et `annulerArrivee(id, version)`, qui envoient `If-Match` via `enTeteVersion` (`lib/api.ts`) ; mutation `useArrivee()` (`lib/query/mutations.ts`), optimiste sur toutes les listes en cache, retour en arrière sur erreur, invalidation de `cles.rendezVous.tout`.
- Statut, annulation, restauration : `changerStatut(id, version, statut)`, `annulerRendezVous(id, version, demande)`, `restaurerStatut(id, version)` ; mutations `useStatutRdv()` → `{ honorer, absent, annuler, restaurer }` (`lib/query/mutations.ts`), optimistes, invalidation de `cles.rendezVous.tout` et de `cles.patients.tout` (dernière visite).
- Les règles des § 7 à 10 sont codées une seule fois dans `lib/regles-rdv.ts` (`refusStatut`, `refusAnnulation`, `refusArrivee`, `refusRestauration`, `MESSAGES_REFUS`, `DELAI_RESTAURATION_MS`), testées dans `lib/regles-rdv.test.ts` : les routes de démo les appliquent, `AppointmentActions` (prop `maintenant`) désactive les boutons correspondants et explique pourquoi.
- Toute nouvelle mutation versionnée suit le même modèle : service avec `enTeteVersion`, `ApiError.versionPerimee` pour reconnaître le 409 de version.
- « Aujourd’hui » est calculé par l’horloge de l’application (`useAujourdhui()`), figée en mode démo au lundi 7 décembre 2026, 09h20, ou à l’instant de `DEMO_MAINTENANT` (mode démo seulement, voir `.env.example`).

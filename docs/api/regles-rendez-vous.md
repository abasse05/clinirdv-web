# Rendez-vous — règles pour l’API .NET

Cahier des charges des rendez-vous : lecture (§ 1 et 14), convention des modifications (§ 6), arrivée en salle d’attente (§ 7), statut Honoré / Absent (§ 8), annulation (§ 9), restauration (§ 10), corrections à venir (§ 11), prise de RDV (§ 12) et reprogrammation (§ 13).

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
| Créneau déjà pris (création, reprogrammation) | 409 | `urn:clinirdv:probleme:creneau-pris`, avec `creneauxProposes` |
| Patient déjà attendu sur un créneau qui chevauche (création, reprogrammation) | 409 | `urn:clinirdv:probleme:patient-indisponible` |
| Créneau impossible (passé, dimanche, hors horaires, au-delà de 90 jours, médecin inactif, inchangé) | 422 | `urn:clinirdv:probleme:creneau-invalide`, avec l’extension `raison` |

- **Extension `raison`** (409 `etat-incompatible` et 422 `creneau-invalide`) : code stable de la règle qui refuse l’action, pour les tests et le support. Valeurs : `RAISONS_REFUS` dans `lib/types.ts`, détaillées aux § 7 à 13. Le front affiche le `detail` et ne dépend pas de `raison`.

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

### 12. Prise de rendez-vous

```
POST /rendez-vous      { patientId, medecinId, debut, motif, precisions?, rappelSms }      (CreerRendezVous)
```

- **Droits** : **Secrétaire et Admin**. Médecin → **403** (il passe par le secrétariat). Sans jeton → **401**.
- **400** (ProblemDetails avec `errors` par champ) : `patientId` ou `medecinId` absent, mal formé ou inconnu ; `debut` absent ou qui n’est pas un instant ISO 8601 en UTC (`2026-12-08T10:00:00Z`) ; `motif` vide ou de plus de **120** caractères (espaces de début et de fin retirés, espaces multiples réduits) ; `precisions` de plus de **250** caractères (vide → `null`) ; `rappelSms` non booléen (absent → `false`). Le BFF le vérifie déjà avant de relayer (`lireDemandeRdv`, `lib/prise-rdv.ts`).
- **422 `creneau-invalide`**, extension `raison`, dans cet ordre :

| Règle | `raison` |
|---|---|
| le médecin est actif | `medecin-inactif` |
| le début est **strictement après** maintenant (un créneau qui commence maintenant est déjà passé) | `creneau-passe` |
| pas le dimanche (clinique fermée), jour pris en heure d’Abidjan | `creneau-dimanche` |
| au plus **90 jours** à l’avance : jour du RDV ≤ aujourd’hui + 90 (le 90ᵉ jour est permis, le 91ᵉ refusé) | `creneau-trop-loin` |
| un début de la grille du médecin : dans une de ses plages du jour, aligné sur `dureeCreneau` à partir du début de la plage, fini avant la fin de la plage (donc jamais pendant la pause) | `creneau-hors-horaires` |

- **409 `creneau-pris`** : un RDV **non annulé** du même médecin chevauche `[debut, debut + dureeCreneau[` (un RDV annulé libère son créneau). Le corps porte `creneauxProposes` : les **3 prochains créneaux libres** du même médecin à partir du créneau demandé, jamais passés ni le dimanche, dans la limite des 90 jours (`Creneau` avec `debut`, `fin`, `disponible: true` ; moins de 3, voire aucun, s’il n’y en a pas). Le conflit est journalisé (type `Conflit`, « Conflit de créneau »).
- **409 `patient-indisponible`** : le patient a déjà un RDV **non annulé** qui chevauche ce créneau, **quel que soit le médecin**. Deux RDV bout à bout (10h00 – 10h30 puis 10h30 – 11h00) ne se chevauchent pas. `detail` sans donnée patient ni médecin.
- Le créneau pris l’emporte sur le patient indisponible : un double envoi du même RDV donne `creneau-pris`.
- **201** : le `RendezVous` créé (`statut` `Planifie`, `fin` = `debut` + `dureeCreneau` du médecin, `creePar` = nom de l’utilisateur du jeton, `creeLe` = maintenant, `arriveLe` `null`), en-têtes `ETag` (version) et `Location: /rendez-vous/{id}`.
- **Rappel par SMS** : `rappelSms` est **enregistré et journalisé**, rien de plus dans la réponse ; l’envoi (la veille) est fait par l’API, de façon asynchrone. En démo, aucun SMS n’est envoyé et l’interface n’annonce jamais d’envoi.
- **Journal** : type `Creation`, action « Création de RDV », entité « Nom Prénoms · mar. 8 déc. 10h00 », changements « Créneau » (« mar. 8 déc. 10h00 – 10h30 »), « Médecin », « Motif », « Précisions », « Rappel SMS demandé » (« Oui » / « Non »).
- Règles pures : `refusCreneau`, `rdvSurCreneau`, `rdvDuPatientSurCreneau`, `prochainsCreneauxLibres`, `finCreneau` (`lib/regles-creneau.ts`), testées dans `lib/regles-creneau.test.ts`.

### 13. Reprogrammation

```
PATCH /rendez-vous/{id}/creneau      { debut }      If-Match: "<version>"
```

Déplacement **du même RDV** (même `id`, même médecin, même patient, même motif) sur un autre créneau : ce n’est ni une annulation ni une création.

- **Droits** : **Secrétaire et Admin** ; Médecin → **403**. **400** : `id`, `If-Match` (§ 6), `debut` absent ou mal formé. **404**. **409 `version-perimee`**.
- **409 `etat-incompatible`**, dans cet ordre (`refusReprogrammation`, `lib/regles-rdv.ts`) :

| Règle | `raison` |
|---|---|
| le RDV est `Planifie` | `statut-non-planifie` |
| il n’a pas commencé (début strictement après maintenant) | `rdv-commence` |
| le patient n’est pas en salle d’attente (`arriveLe` vide) | `patient-arrive` |

- **422 `creneau-invalide`** : `creneau-identique` si `debut` est le début actuel, puis les mêmes règles qu’au § 12.
- **409 `creneau-pris`** et **409 `patient-indisponible`** : comme au § 12, le RDV déplacé étant exclu du contrôle (il ne s’occupe pas lui-même). Les créneaux proposés n’incluent jamais son créneau actuel.
- **200** : le `RendezVous` déplacé (`debut`, `fin` = `debut` + `dureeCreneau`), nouvelle `version`, en-tête `ETag`. `creePar`, `creeLe`, `rappelSms` inchangés.
- Un changement de statut mémorisé pour la restauration (§ 10) ne peut plus être restauré après un déplacement (la version a changé : `aucun-changement`).
- **Journal** : type `Modification`, action « Reprogrammation de RDV », entité au nouveau créneau, changement « Créneau » avant → après (« mar. 8 déc. 10h30 – 11h00 » → « mer. 9 déc. 09h30 – 10h00 »).

### 14. Lecture d’un rendez-vous

`GET /rendez-vous/{id}` → **200** : le `RendezVous`, en-tête `ETag`. Tous les rôles ; un médecin ne lit que ses propres RDV (**403** sinon, comme au § 3). **400** (`id` mal formé), **401**, **404**. Sert l’écran de reprogrammation, qui a besoin de la version à jour.

## Côté front

- Lecture : `listerRendezVous({ du, au, medecinId })` (`lib/services/rendez-vous.ts`), requête `requetes.rendezVous(...)` (`lib/query/requetes.ts`).
- Arrivée : `marquerArrivee(id, version)` et `annulerArrivee(id, version)`, qui envoient `If-Match` via `enTeteVersion` (`lib/api.ts`) ; mutation `useArrivee()` (`lib/query/mutations.ts`), optimiste sur toutes les listes en cache, retour en arrière sur erreur, invalidation de `cles.rendezVous.tout`.
- Statut, annulation, restauration : `changerStatut(id, version, statut)`, `annulerRendezVous(id, version, demande)`, `restaurerStatut(id, version)` ; mutations `useStatutRdv()` → `{ honorer, absent, annuler, restaurer }` (`lib/query/mutations.ts`), optimistes, invalidation de `cles.rendezVous.tout` et de `cles.patients.tout` (dernière visite).
- Les règles des § 7 à 10 sont codées une seule fois dans `lib/regles-rdv.ts` (`refusStatut`, `refusAnnulation`, `refusArrivee`, `refusRestauration`, `MESSAGES_REFUS`, `DELAI_RESTAURATION_MS`), testées dans `lib/regles-rdv.test.ts` : les routes de démo les appliquent, `AppointmentActions` (prop `maintenant`) désactive les boutons correspondants et explique pourquoi.
- Toute nouvelle mutation versionnée suit le même modèle : service avec `enTeteVersion`, `ApiError.versionPerimee` pour reconnaître le 409 de version.
- Prise de RDV et reprogrammation : `creerRendezVous(demande)`, `reprogrammerRendezVous(id, version, debut)`, `lireRendezVous(id)` ; mutations `useCreerRendezVous()` (sans affichage optimiste : le serveur peut refuser le créneau) et `useReprogrammerRdv()` (optimiste) ; `ApiError.creneauPris`, `patientIndisponible`, `creneauInvalide`. Écran : `/rendez-vous/nouveau` (assistant en 5 étapes, `?rdv=<id>` pour reprogrammer), URL et validation dans `lib/prise-rdv.ts`, règles de créneau partagées avec le serveur dans `lib/regles-creneau.ts`.
- « Aujourd’hui » est calculé par l’horloge de l’application (`useAujourdhui()`), figée en mode démo au lundi 7 décembre 2026, 09h20, ou à l’instant de `DEMO_MAINTENANT` (mode démo seulement, voir `.env.example`).

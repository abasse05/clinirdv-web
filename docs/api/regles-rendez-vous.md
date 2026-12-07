# Rendez-vous — règles pour l’API .NET

Cahier des charges des rendez-vous, tiré des tableaux de bord (étape 4) : lecture, convention des modifications (§ 6) et arrivée en salle d’attente (§ 7). Les autres modifications (statut, annulation, création) seront ajoutées avec les écrans correspondants, en suivant le § 6.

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

**Règle de toutes les modifications d’une ressource versionnée** (RDV aujourd’hui ; patients, médecins et comptes ensuite) : arrivée, changement de statut, annulation, reprogrammation, modification.

- **La version attendue voyage dans l’en-tête `If-Match`**, sous forme d’ETag fort entre guillemets : `If-Match: "AAAAAAAAB9E="`. Elle ne figure **jamais** dans le corps (`AnnulerRendezVous.version` sera retiré à l’écran d’annulation).
- **Les réponses de succès portent l’en-tête `ETag`** avec la nouvelle version (`ETag: "AAAAAAAAB+A="`), en plus du champ `version` du JSON.
- **400** si `If-Match` est absent, faible (`W/"…"`), vaut `*`, contient plusieurs valeurs ou est mal formé. Le BFF le vérifie déjà avant de relayer (`lireIfMatch`, `lib/server/http.ts`).
- **Ordre des contrôles** : 401/403 (jeton, rôle, périmètre) → 400 (paramètres, `If-Match`) → 404 → **409 version périmée** → 409 état incompatible → modification. `If-Match` est une précondition : une version périmée l’emporte sur les règles métier.
- **Version périmée → 409**, et non 412 :
  - le contrat existant et le front (`ApiError.conflit`, `messageErreur`, absence de nouvelle tentative) traitent déjà le conflit de version en 409 ;
  - le geste attendu est le même que pour les autres conflits : recharger, puis montrer ce qui a changé ; un 412 ajouterait un second chemin d’erreur sans bénéfice pour l’utilisateur ;
  - RFC 9110 recommande 412 pour un `If-Match` qui échoue : pour rester explicite, le ProblemDetails porte un `type` dédié.
- **Types de ProblemDetails** (`TYPES_PROBLEME`, `lib/types.ts`) pour distinguer les 409 :

| Cas | `status` | `type` |
|---|---|---|
| Version périmée (modifié sur un autre poste) | 409 | `urn:clinirdv:probleme:version-perimee` |
| Action impossible dans l’état actuel (RDV annulé, déjà arrivé…) | 409 | `urn:clinirdv:probleme:etat-incompatible` |
| Créneau déjà pris (création, reprogrammation) | 409 | `about:blank`, avec `creneauxProposes` |

- Le `detail` est une phrase française prête à afficher, **sans donnée patient** (pas de nom dans un message d’erreur).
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
- **409 `etat-incompatible`** :
  - statut différent de `Planifie` (honoré, annulé, absent) ;
  - RDV d’un autre jour que le jour courant (heure d’Abidjan) ;
  - POST alors que `arriveLe` est déjà renseigné ; DELETE alors qu’il est `null`.
- **Journal** : type `Modification`, action « Arrivée du patient » ou « Arrivée annulée », changement `arriveLe` (libellé « Arrivée », heures avant / après au format `09h20`).
- Un changement de statut ultérieur (Honoré, Absent, Annulé) **ne modifie pas** `arriveLe` : l’heure d’arrivée reste consultable.

## Côté front

- Lecture : `listerRendezVous({ du, au, medecinId })` (`lib/services/rendez-vous.ts`), requête `requetes.rendezVous(...)` (`lib/query/requetes.ts`).
- Arrivée : `marquerArrivee(id, version)` et `annulerArrivee(id, version)`, qui envoient `If-Match` via `enTeteVersion` (`lib/api.ts`) ; mutation `useArrivee()` (`lib/query/mutations.ts`), optimiste sur toutes les listes en cache, retour en arrière sur erreur, invalidation de `cles.rendezVous.tout`.
- Toute nouvelle mutation versionnée suit le même modèle : service avec `enTeteVersion`, `ApiError.versionPerimee` pour reconnaître le 409 de version.
- « Aujourd’hui » est calculé par l’horloge de l’application (`useAujourdhui()`), figée en mode démo au lundi 7 décembre 2026, 09h20.

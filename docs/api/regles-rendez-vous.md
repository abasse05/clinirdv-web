# Rendez-vous — règles pour l’API .NET

Cahier des charges de la lecture des rendez-vous, tiré des tableaux de bord (étape 4). Les modifications (statut, annulation, création) seront ajoutées avec les écrans correspondants.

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

## Côté front

- Service : `listerRendezVous({ du, au, medecinId })` (`lib/services/rendez-vous.ts`), requête `requetes.rendezVous(...)` (`lib/query/requetes.ts`).
- « Aujourd’hui » est calculé par l’horloge de l’application (`useAujourdhui()`), figée en mode démo au lundi 7 décembre 2026, 09h20.

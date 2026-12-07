# Statistiques d’activité — règles pour l’API .NET

Cahier des charges des indicateurs du tableau de bord Admin (maquette AD-Bureau, étape 4).

## Contexte

- Route BFF : `GET /api/statistiques/activite?du=…&au=…`, protégée par `protegerRoute` (rôle Admin), relayée vers l’API, ou calculée par le magasin de démo si `AUTH_MODE=demo` (`lib/server/demo/statistiques.ts`).
- Les agrégats sont calculés **par l’API**, en base : le navigateur ne télécharge pas tous les RDV d’une période pour compter.

## Règles

### 1. Activité sur une période

`GET /statistiques/activite?du=AAAA-MM-JJ&au=AAAA-MM-JJ`

**200** : `StatistiquesActivite` (voir `lib/types.ts`)

| Champ | Contenu |
|---|---|
| `du`, `au` | Période demandée, bornes incluses. |
| `total` | Nombre de RDV dont le début tombe dans la période, **tous statuts** confondus. |
| `parStatut` | Répartition `Planifie` / `Honore` / `Annule` / `Absent` (les 4 clés toujours présentes). |
| `periodePrecedente` | `{ du, au, total }` de la période de comparaison (voir § 2). |
| `parJour` | Un élément par jour d’ouverture de la période, **dimanches exclus**, y compris les jours à 0. |
| `parMedecin` | `{ medecin, total, annules }`, médecins actifs (et inactifs ayant eu des RDV), du plus chargé au moins chargé. |
| `medecins` | `{ actifs, total, inactifs: [{ medecin, motif }] }`. |
| `nouveauxPatients` | Dossiers patients créés pendant la période. |

- Le taux d’annulation (`parStatut.Annule / total`) et la variation (`total / periodePrecedente.total - 1`) sont calculés par le front.
- Les jours s’entendent en heure d’Abidjan.

### 2. Période de comparaison

- Mois civil complet (du 1er au dernier jour) → **mois civil précédent**.
- Sinon → même période décalée d’un **nombre entier de semaines** (arrondi supérieur), pour comparer les mêmes jours ouvrés : un lundi avec le lundi précédent, une semaine du lundi au samedi avec la précédente.

### 3. Validation (400)

- `du` et `au` obligatoires, au format `AAAA-MM-JJ`, `du ≤ au`, **31 jours au plus**.

### 4. Droits

- **Admin** uniquement. Secrétaire et Médecin → **403**. Sans jeton → **401**.
- Aucune donnée nominative de patient dans la réponse : seulement des nombres et des fiches médecins résumées.

## Côté front

- Service : `statistiquesActivite({ du, au })` (`lib/services/statistiques.ts`), requête `requetes.activite(...)`.
- La période (Jour / Semaine / Mois) et la date viendront des paramètres d’URL (écran 4d).

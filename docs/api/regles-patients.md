# Patients — règles pour l’API .NET

Cahier des charges des dossiers patients, tiré du tableau de bord Médecin (étape 4c) : historique et dernière visite. La liste, la recherche et la fiche viendront avec les écrans P-*.

## Contexte

- Route BFF : `GET /api/patients/{id}/historique`, protégée par `protegerRoute`, relayée vers l’API (`lib/server/relais-api.ts`), ou servie par le magasin de démo si `AUTH_MODE=demo`.
- JSON en camelCase, énumérations en chaînes, erreurs en `ProblemDetails`. Fuseau : `Africa/Abidjan`.

## Règles

### 1. Historique d’un patient

`GET /patients/{id}/historique?taille=20`

- **200** : `HistoriquePatient` (`lib/types.ts`) :

  ```json
  {
    "patient": { "id": "p-205", "nom": "Koffi", "prenoms": "Ange", "telephone": "+2250741296308", "sexe": "Homme", "dateNaissance": "1992-05-19" },
    "derniereVisite": { "rendezVousId": "r-h001", "debut": "2026-08-12T10:00:00Z", "medecin": { "id": "m-np", "nom": "N’Guessan", "prenoms": "Paul", "specialite": "Médecine générale" } },
    "rendezVous": [ /* RendezVous[], du plus récent au plus ancien */ ]
  }
  ```

- **`derniereVisite`** : le RDV **honoré** le plus récent **commencé avant maintenant** (horloge du serveur), dans le périmètre de l’appelant ; `null` s’il n’y en a pas. Affichée « Dernière visite : 12 août 2026 » sur le tableau de bord du médecin.
- **`rendezVous`** : tous statuts, passés et à venir, triés par `debut` décroissant puis `id`, limités à `taille`.
- **`taille`** : entier de 1 à 50, 20 par défaut. Hors bornes ou mal formé → **400**. `id` mal formé → **400**. Patient inconnu → **404**.

### 2. Droits par rôle

- **Secrétaire, Admin** : tous les patients, tous leurs RDV.
- **Médecin** :
  - seulement un patient qui a **au moins un RDV avec lui** (tous statuts, toutes dates), sinon **403** (« Vous ne voyez que vos propres patients et rendez-vous. ») ;
  - et seulement **ses propres** RDV avec ce patient, dans `rendezVous` comme pour `derniereVisite` : les consultations chez un confrère ne lui sont pas montrées (secret médical) ;
  - son identifiant de médecin se déduit du jeton, jamais d’un paramètre ; compte non rattaché à une fiche → **403**.
- Sans jeton → **401**.
- Ordre des contrôles : 401/403 (jeton, rôle) → 400 → 404 → 403 (périmètre du médecin).

### 3. Journal

- La lecture n’est pas journalisée. Les refus 403 peuvent l’être, sans donnée patient.

## Côté front

- Service : `historiquePatient(id)` (`lib/services/patients.ts`), requête `requetes.historiquePatient(id)`, clé `cles.patients.historique(id)`.
- Les mutations de statut (`useStatutRdv`) invalident `cles.patients.tout` : la dernière visite se met à jour après « Marquer honoré ».

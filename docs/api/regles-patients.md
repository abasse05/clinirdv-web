# Patients — règles pour l’API .NET

Ce document est le cahier des charges des dossiers patients. Il couvre la liste et la recherche, la fiche, la création, la détection des doublons possibles, la modification, l’historique, les droits et le journal. Il est tiré de l’écran Patients (planches P-Mobile, P-Bureau, PF-Bureau, BL-Patients et BL-FormPatient) et du tableau de bord Médecin.

## Contexte

- **Routes BFF** :
  - `GET /api/patients` et `POST /api/patients` ;
  - `GET /api/patients/{id}` et `PATCH /api/patients/{id}` ;
  - `GET /api/patients/{id}/historique`.

  Chaque route est protégée par `protegerRoute`. Elle est relayée vers l’API (`lib/server/relais-api.ts`), ou servie par le magasin de démo si `AUTH_MODE=demo`.
- **Format** : JSON en camelCase, énumérations en chaînes (`Femme`, `Homme`), erreurs en `ProblemDetails`. Fuseau : `Africa/Abidjan`.
- **Règles pures** : elles sont partagées par les routes et l’écran, dans `lib/patients.ts` (tests : `lib/patients.test.ts`). Elles couvrent la validation, la recherche, les doublons, les différences avant / après et les repères de RDV. L’API .NET doit appliquer les mêmes règles.
- **Ressource versionnée** : `Patient.version` est un jeton opaque, de type rowversion. Il suit la convention de `regles-rendez-vous.md` § 6 : `If-Match` sur `PATCH`, `ETag` dans les réponses, 409 `version-perimee`.

## Règles

### 1. Liste et recherche

`GET /patients?q=&page=1&taille=20`

**200 : `PagePatients`** (`lib/types.ts`). Champs de la réponse :

- **`items`** : chaque élément est un `PatientListe`, c’est-à-dire un `Patient` complet avec en plus `dernierRdv` et `prochainRdv`. Ces deux champs valent `{ rendezVousId, debut, statut }` ou `null`. Les patients sont triés par nom, puis prénoms, puis numéro de dossier (ordre alphabétique français, sans tenir compte des accents ni des majuscules).
- **`total`** : nombre de patients qui correspondent à la recherche.
- **`page`** et **`taillePage`** : page renvoyée et taille de page.
- **`totalDossiers`** : tout le périmètre de l’appelant, sans la recherche. C’est le chiffre de « 35 dossiers » et de « 4 patients sur 35 ».
- **`nouveauxCeMois`** : dossiers du périmètre créés pendant le mois civil en cours (fuseau d’Abidjan).

**`q`, la recherche instantanée** :

- La recherche ignore les espaces au début et à la fin. Vide, elle renvoie tous les patients.
- **Chiffres seuls** (espaces, `+`, `.` et `-` tolérés) : la recherche est une suite de chiffres du numéro local à 10 chiffres. L’indicatif 225 est retiré s’il est précédé de `+` ou si la recherche dépasse 10 chiffres. Exemples : « 07 08 12 », « 3456 », « +225 07 47 90 ».
- **Sinon, recherche par nom** : chaque mot de la recherche doit **commencer** un mot du nom ou des prénoms, dans n’importe quel ordre. La comparaison ignore les accents, les majuscules et les apostrophes ; un trait d’union compte comme une espace.
  - « kou » trouve Kouassi, Kouamé et Kouadio.
  - « aya kou » trouve Kouassi Aya.
  - « nguess » trouve N’Guessan.
  - « laure » trouve Marie-Laure.
- `q` fait au plus 100 caractères.

**Repères de chaque ligne** (`reperesRdv`) :

- `dernierRdv` est le RDV **commencé avant maintenant** le plus récent, **hors annulés** (honoré, absent, ou planifié encore à renseigner). L’écran affiche « 7 déc. 2026 (absente) » si le statut est `Absent`.
- `prochainRdv` est le RDV **planifié** dont le début est **à partir de maintenant**, le plus proche. L’écran affiche « Aujourd’hui 09h30 » si c’est aujourd’hui.
- Pour un médecin, ces deux repères ne portent que sur **ses** RDV.

**Erreurs** :

- **400** :
  - `q` de plus de 100 caractères ;
  - `page` qui n’est pas un entier supérieur ou égal à 1 ;
  - `taille` qui n’est pas un entier de 1 à 50.
- **401** sans jeton.
- Une page au-delà du total renvoie **200** avec `items` vide.

### 2. Fiche

`GET /patients/{id}`

- **200** : le `Patient` complet. Champs : `id`, `numeroDossier`, `nom`, `prenoms`, `sexe`, `dateNaissance`, `telephone` en E.164, `adresse` ou `null`, `creeLe`, `creePar`, `version`. La réponse porte l’en-tête `ETag: "<version>"`.
- **400** si l’`id` est mal formé. **404** si le patient est inconnu. **403** pour le patient d’un confrère (§ 6).

### 3. Création

`POST /patients`, corps `CreerPatient` :

```json
{ "nom": "Konan", "prenoms": "Affoué Grâce", "sexe": "Femme", "dateNaissance": "1990-06-12",
  "telephone": "+2250758412233", "adresse": "Cocody Angré", "doublonsConfirmes": [] }
```

**Validation** (`validerPatient`) : une erreur renvoie **400** avec `errors` par champ (`{ "telephone": ["Le numéro doit comporter 10 chiffres."] }`).

| Champ | Règle |
|---|---|
| `nom` | Obligatoire, 80 caractères au plus. Lettres (accents compris), espaces, apostrophes, traits d’union et points. Espaces multiples réduits. |
| `prenoms` | Mêmes règles que `nom`, 120 caractères au plus. |
| `sexe` | `Femme` ou `Homme`. |
| `dateNaissance` | Date ISO `AAAA-MM-JJ` réelle (pas de 31/02) ; ni future (aujourd’hui accepté), ni de plus de 120 ans révolus. |
| `telephone` | **Exactement 10 chiffres**, préfixes 01, 05, 07, 21, 25 ou 27. Accepté en E.164 (`+225…`) ou en chiffres locaux, stocké en E.164. Plus de 10 chiffres → 400 : jamais tronqué. |
| `adresse` | Facultative, 200 caractères au plus. Vide → `null`. |

**Doublons possibles** : voir § 4.

**201** : le `Patient` créé. La réponse porte les en-têtes `ETag` et `Location: /api/patients/{id}`. Le serveur attribue :
- `numeroDossier` (« P-00713 ») ;
- `creeLe`, qui est maintenant ;
- `creePar`, le nom de l’auteur ;
- `version`.

### 4. Doublons possibles (avertissement, pas refus)

**Détection** (`detecterDoublons`). Un patient existant est un doublon possible dans deux cas :
- **`telephone`** : même numéro ;
- **`identite`** : **mêmes nom et prénoms** et **même date de naissance**. Les noms sont comparés sans accent, majuscule ni apostrophe, et un trait d’union compte comme une espace. Le même nom de famille avec des prénoms différents ne suffit pas.

**Réponse** :
- La création renvoie **409** avec `type` `urn:clinirdv:probleme:doublon-possible` (`TYPES_PROBLEME.doublonPossible`) et l’extension `doublons`. Chaque élément est un `DoublonPatient`, qui contient : `id`, `numeroDossier`, `nom`, `prenoms`, `sexe`, `dateNaissance`, `telephone` et `motifs`. Il n’y a ni adresse ni version.
- Les doublons qui ont les deux motifs viennent en premier, puis l’ordre de la liste.
- Le `detail` ne contient aucune donnée patient.

**Confirmation** :
- L’utilisateur confirme explicitement avec « Créer quand même ». La même requête est alors renvoyée avec `doublonsConfirmes`, la liste des identifiants vus (au plus 20).
- La création passe si **tous** les doublons détectés figurent dans cette liste. Un doublon apparu entre-temps redonne un 409.
- `doublonsConfirmes` mal formé → **400**.

**Journal** : une création confirmée est inscrite ainsi :
- action « Création de patient malgré un doublon possible » ;
- une ligne « Doublon possible confirmé » qui donne les numéros de dossier et les motifs (« P-00412 (mêmes nom, prénoms et date de naissance) »).

**À la modification** (§ 5) : le même contrôle s’applique **seulement si le téléphone, le nom, les prénoms ou la date de naissance changent** (`doitControlerDoublons`). Changer seulement les majuscules ne compte pas. Le patient modifié est exclu de la comparaison. On retrouve la même confirmation (« Enregistrer quand même ») et la même inscription au journal (« Modification de patient malgré un doublon possible »).

### 5. Modification

`PATCH /patients/{id}`, avec l’en-tête `If-Match: "<version>"`. Le corps est un `ModifierPatient` qui ne contient **que les champs modifiés**, avec `doublonsConfirmes` en option :

```json
{ "telephone": "0708123456", "adresse": "Cocody Angré, 8ᵉ tranche, Abidjan" }
```

**Ordre des contrôles** (`regles-rendez-vous.md` § 6) :
1. 401/403 : jeton, rôle, origine ;
2. 400 : `id`, `If-Match` absent, faible ou mal formé, corps invalide, `errors` par champ (`validerModification`), aucun champ connu ;
3. 404 ;
4. 409 `version-perimee` (« Ce dossier vient d’être modifié sur un autre poste. ») ;
5. 409 `doublon-possible` (§ 4) ;
6. la modification.

**Réponse** :
- **200** : le `Patient` à jour, avec un nouvel `ETag`.
- Si aucune valeur ne change réellement, la réponse est **200** avec le patient inchangé et la même version. Rien n’est journalisé.

**Effets** :
- Le nom, les prénoms, le téléphone, le sexe et la date de naissance recopiés dans les RDV du patient (`RendezVous.patient`) suivent la modification.
- La version des RDV ne change pas.

**Côté écran, en cas de conflit de version** :
- la fiche est rechargée et la saisie conservée ;
- les champs que l’utilisateur n’a pas touchés prennent les valeurs à jour (`fusionnerSurConflit`) ;
- les valeurs changées sur l’autre poste sont montrées ;
- deux choix : « Enregistrer mes valeurs » ou « Reprendre la version à jour ».

### 6. Droits par rôle

- **Secrétaire, Admin** : ils voient tous les patients, les créent et les modifient.
- **Médecin** :
  - **lecture seule** : `POST` et `PATCH` → 403 ;
  - il ne voit que les patients qui ont **au moins un RDV avec lui** (tous statuts, toutes dates) ;
  - la liste ne contient que ces patients, et `GET /patients/{id}` renvoie 403 pour un autre patient (« Vous ne voyez que vos propres patients et rendez-vous. ») ;
  - les repères et l’historique ne portent que sur **ses** RDV ;
  - son identifiant se déduit du jeton, jamais d’un paramètre ;
  - un compte qui n’est rattaché à aucune fiche reçoit 403.
- Sans jeton → **401**.

### 7. Historique

`GET /patients/{id}/historique?taille=20`

**200 : `HistoriquePatient`** (`lib/types.ts`) :

```json
{
  "patient": { "id": "p-205", "nom": "Koffi", "prenoms": "Ange", "telephone": "+2250741296308", "sexe": "Homme", "dateNaissance": "1992-05-19" },
  "derniereVisite": { "rendezVousId": "r-h001", "debut": "2026-08-12T10:00:00Z", "medecin": { "id": "m-np", "nom": "N’Guessan", "prenoms": "Paul", "specialite": "Médecine générale" } },
  "rendezVous": [ /* RendezVous[], du plus récent au plus ancien */ ]
}
```

- **`derniereVisite`** : le RDV **honoré** le plus récent **commencé avant maintenant** (horloge du serveur), dans le périmètre de l’appelant ; `null` s’il n’y en a pas.
- **`rendezVous`** : tous statuts, passés et à venir, triés par `debut` décroissant puis `id`, limités à `taille`. L’écran en tire les « Prochains rendez-vous » (planifiés à venir) et l’« Historique » (le reste).
- **`taille`** : entier de 1 à 50, 20 par défaut. Hors bornes ou mal formé → **400**. `id` mal formé → **400**. Patient inconnu → **404**.
- Médecin : seulement ses RDV, comme au § 6. Ordre des contrôles : 401/403 → 400 → 404 → 403 (périmètre du médecin).

### 8. Journal

- **Création** : type `Creation`, action « Création de patient », entité « Kouassi Aya · n° P-00412 ». Chaque champ renseigné est inscrit dans `changements` (avant `null`).
- **Modification** : type `Modification`, action « Modification de patient ». `changements` contient les valeurs avant / après affichées (téléphone « +225 07 08 … », date « 14/03/1981 ») ; `champsInchanges` contient le reste.
- **Doublon confirmé** : voir § 4.
- **Lectures** : la liste, la fiche et l’historique ne sont pas journalisés. Les refus 403 peuvent l’être, sans donnée patient.
- Le journal est en ajout seul.

## Côté front

- **Services** (`lib/services/patients.ts`) : `listerPatients`, `lirePatient`, `creerPatient`, `modifierPatient` (avec `enTeteVersion`) et `historiquePatient`.
- **Requêtes** : `requetes.patients`, `requetes.patient` et `requetes.historiquePatient`. Clés : `cles.patients.liste`, `cles.patients.fiche` et `cles.patients.historique`.
- **Mutations** : `useCreerPatient` et `useModifierPatient`.
  - Pas d’affichage optimiste : le formulaire attend le serveur (400, 409).
  - La fiche en cache prend la réponse, puis sont invalidés les patients, les RDV et le journal.
- **Erreurs** : `ApiError.doublonPossible` et `ApiError.versionPerimee`.
- **Écrans** :
  - `/patients?q=&page=&patient=` : liste et fiche ;
  - `/patients/nouveau` et `/patients/modifier?patient=<id>` : Secrétaire et Admin (`ACCES`, layout `(edition)`).
- **Tests** : `yarn test` (`lib/patients.test.ts`, `lib/server/demo/magasin.test.ts`) et `scripts/verif/tests-patients.sh` (curl).

# Médecins — règles pour l’API .NET

Cahier des charges des fiches médecins : lecture (tableaux de bord, étape 4) et gestion par l’Admin (écrans G-*, `/admin/medecins`). Les règles pures sont dans `lib/medecins.ts` (testées dans `lib/medecins.test.ts`). L’API doit appliquer les mêmes règles.

## Contexte

- Routes BFF :
  - `GET` et `POST /api/medecins` ;
  - `GET` et `PATCH /api/medecins/{id}` ;
  - `GET /api/medecins/{id}/a-reprogrammer`.
- Chaque route passe par `protegerRoute`. Elle relaie vers l’API (`lib/server/relais-api.ts`) ou, si `AUTH_MODE=demo`, utilise le magasin de démo.
- JSON en camelCase, erreurs en `ProblemDetails`.
- **Un médecin n’est jamais supprimé** : il n’existe aucune route `DELETE`.

## Règles

### 1. Liste

`GET /medecins`

- **200** : `Medecin[]` (voir `lib/types.ts`). Chaque fiche porte :
  - l’identité ;
  - `specialite`, `actif`, `motifInactivite` (motif court, « En congé ») et `dateRetour` (jour ISO, facultative) ;
  - `dureeCreneau` et `horaires` (jour 1 = lundi … 6 = samedi, `debut` et `fin` en `HH:mm`, heure d’Abidjan) ;
  - `version`.
- La liste contient les médecins **actifs et inactifs**. Le tableau de bord Admin affiche « 5 / 6 » et le motif du médecin inactif (« En congé jusqu’au lundi 14 décembre »).
- Tri : par nom, puis par prénoms (ordre français).
- `GET /medecins/{id}` renvoie une fiche, avec l’en-tête `ETag`. Un identifiant inconnu donne **404**.

### 2. Droits par rôle

- **Secrétaire, Admin** : lecture de tous les médecins.
- **Médecin** : **sa seule fiche**, déduite du jeton (compte rattaché via `utilisateurId`). Il en a besoin pour ses horaires, ses créneaux libres et sa pause. Fiche d’un confrère → **403**. Compte médecin non rattaché → **403**.
- **Création et modification** : **Admin** uniquement. Secrétaire et Médecin → **403**.
- **RDV à reprogrammer** (§ 7) : Secrétaire et Admin.
- Sans jeton valide → **401**.

### 3. Données exposées

- `utilisateurId` ne sert qu’au rattachement d’un compte (`regles-comptes.md`, § 3). L’API peut l’omettre pour la Secrétaire. Cette ressource ne contient aucune donnée du compte (e-mail, dernière connexion).
- Un médecin inactif reste lisible, avec `actif: false`. Il n’est plus proposé à la prise de RDV, et la route `creneaux` le refuse (`regles-rendez-vous.md`).

### 4. Création

`POST /medecins` avec `{ nom, prenoms, specialite, dureeCreneau, horaires, actif, motifInactivite?, dateRetour? }`

- Validation identique à `validerMedecin` ; en cas d’erreur, **400** avec `errors` par champ :
  - **nom** : sans « Dr » (retiré s’il est saisi), 80 caractères au plus, lettres, espaces, apostrophes et traits d’union uniquement ;
  - **prénoms** : 120 caractères au plus ;
  - **spécialité** : obligatoire, 60 caractères au plus ;
  - **durée de créneau** : parmi 10, 15, 20, 30, 45 et 60 minutes ;
  - **horaires** : voir § 5 ; un médecin actif a au moins une plage ;
  - **médecin inactif** : motif obligatoire (60 caractères au plus) ; date de retour facultative, postérieure à aujourd’hui (heure d’Abidjan). Les horaires sont gardés pour la réactivation ;
  - **médecin actif** : le motif et la date de retour sont effacés.
- **201** : la fiche créée, sans compte rattaché, avec les en-têtes `ETag` et `Location`. La création est journalisée (« Création de fiche médecin », type `Creation`, valeurs de chaque champ).

### 5. Horaires

Règles de `validerHoraires` :

- Jours de 1 à 6 (lundi à samedi). Le dimanche est fermé.
- Heures au format `HH:mm`, au pas de 5 minutes, comprises entre 06h00 et 21h00.
- Le début précède la fin, et une plage contient au moins un créneau (fin − début ≥ durée de créneau).
- Au plus **deux plages par jour** (matin et après-midi), sans chevauchement. Il faut une vraie pause entre elles : deux plages bout à bout (08h–12h et 12h–17h) sont refusées, il faut les réunir.
- Message d’erreur par jour (« Lundi : la fin doit suivre le début. »), regroupé dans `errors.horaires`.
- L’écran propose les heures au quart d’heure. Une heure au pas de 5 minutes reçue de l’API reste affichée et choisie.

### 6. Modification et RDV à reprogrammer

`PATCH /medecins/{id}` avec la fiche complète (même corps que § 4, plus `rdvConfirmes?: string[]`) et l’en-tête `If-Match: "<version>"`.

Ordre des contrôles :

1. **401** puis **403** (rôle, origine).
2. **400** : id, `If-Match` absent ou invalide, corps, `rdvConfirmes` (une liste d’au plus 500 identifiants), `errors` par champ.
3. **404** : médecin inconnu.
4. **409 `version-perimee`** : `If-Match` est une précondition, elle passe avant les règles métier.
5. **409 `rdv-a-reprogrammer`** : la modification ferait sortir des RDV de ses horaires. Sont concernés les RDV `Planifie` pas encore commencés :
   - qui ne tiennent plus entièrement dans une plage de leur jour avec les nouveaux horaires ;
   - ou **tous** ceux du médecin s’il devient inactif.

   Seuls les RDV **nouvellement** concernés comptent : ceux qui l’étaient déjà ne redemandent rien.
   - La réponse porte l’extension `rendezVous: RdvAReprogrammer[]` (id, début, fin, motif, patient avec nom, prénoms et téléphone, `medecin.id`), triée par début.
   - Le `detail` donne le nombre et rappelle qu’aucun RDV ne sera annulé.
   - **Rien n’est enregistré.**
6. **Confirmation** : l’Admin renvoie la requête avec `rdvConfirmes` = les identifiants reçus. Si la liste a changé entre-temps (un nouveau RDV est concerné), l’API répond de nouveau **409** avec la liste à jour.
7. Une fiche inchangée donne **200** avec la fiche telle quelle, et rien n’est journalisé.
8. Sinon : **200**, la fiche à jour avec un nouvel `ETag`. La modification est journalisée (« Modification de fiche médecin », type `Modification`) :
   - champs avant et après, et liste des champs inchangés ;
   - en cas de confirmation, l’action se termine par « · N RDV à reprogrammer (confirmé) » ;
   - une ligne « RDV à reprogrammer (confirmé) » liste « mar. 8 déc. 16h30 · Nom Prénoms ».

Règles complémentaires :

- **Aucun RDV n’est jamais annulé ni déplacé automatiquement**, que ce soit par un changement d’horaires, de durée de créneau ou une désactivation.
- **Durée de créneau** : un RDV pris garde sa durée. Un RDV qui reste dans une plage mais n’est plus aligné sur la nouvelle grille n’est pas signalé : l’occupation des créneaux se calcule par chevauchement (`rdvSurCreneau`, `lib/regles-creneau.ts`).
- Le résumé `medecin` (nom, prénoms, spécialité) recopié dans les RDV suit la fiche.

### 7. RDV à reprogrammer

`GET /medecins/{id}/a-reprogrammer` → `RdvAReprogrammer[]`

- Ce sont les RDV `Planifie` pas encore commencés qui ne tiennent plus dans les horaires du médecin, ou tous s’il est inactif. Ils sont triés par début.
- La liste est **calculée à chaque lecture**, sans drapeau stocké. Un RDV reprogrammé dans les horaires, annulé ou honoré en sort sans autre action.
- Droits : Secrétaire et Admin, les rôles qui reprogramment. Réponses 400, 401, 403 et 404.

## Côté front

- Services (`lib/services/medecins.ts`) : `listerMedecins`, `lireMedecin`, `creerMedecin`, `modifierMedecin(id, version, demande)` et `rdvAReprogrammer(id)`.
- Requêtes : `requetes.medecins()` (mise en cache 5 min), `requetes.medecin(id)` et `requetes.rdvAReprogrammer(id)` (toujours relue).
- Mutations : `useCreerMedecin` et `useModifierMedecin`, non optimistes. Elles invalident les médecins, les RDV, les statistiques, les comptes et le journal.
- Écran `/admin/medecins?medecin=&nouveau=1` :
  - sur un 409 `rdv-a-reprogrammer`, un `Dialog` liste les RDV ; « Confirmer » renvoie la fiche avec `rdvConfirmes` ;
  - ensuite, la fiche liste les RDV à reprogrammer, avec un lien vers l’agenda (`?date=&vue=jour&medecin=&rdv=`).

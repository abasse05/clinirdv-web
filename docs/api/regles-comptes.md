# Comptes utilisateurs — règles pour l’API .NET

Cahier des charges de la gestion des comptes par l’Admin (écrans G-*, `/admin/comptes`). Les règles pures sont dans `lib/comptes.ts` (testées dans `lib/comptes.test.ts`) et `lib/mot-de-passe.ts`. L’API doit appliquer les mêmes règles.

## Contexte

- Routes BFF :
  - `GET` et `POST /api/comptes` ;
  - `GET` et `PATCH /api/comptes/{id}` ;
  - `POST /api/comptes/{id}/reinitialisation`.
- Toutes sont réservées à l’**Admin** (`protegerRoute`). Elles relaient vers l’API ou, si `AUTH_MODE=demo`, utilisent la collection de démo `lib/server/demo/comptes.ts`.
- Secrétaire et Médecin → **403** ; sans jeton → **401**.
- **Un compte n’est jamais supprimé**, seulement désactivé. Il n’existe aucune route `DELETE`.
- Jamais de mot de passe, d’empreinte ni de jeton dans une réponse de lecture, un log ou le journal d’audit.

## Règles

### 1. Liste

`GET /comptes` → `Compte[]`

- Chaque compte porte : `id`, `nomComplet`, `email`, `role`, `actif`, `derniereConnexion`, `desactiveLe`, `medecinId`, `doitChangerMotDePasse` et `version`.
- Tri : actifs d’abord, puis Admin, Secrétaires et Médecins, puis par nom (sans « Dr »).
- Les filtres (Tous, un rôle parmi les comptes actifs, Désactivés) sont appliqués par l’écran.
- `GET /comptes/{id}` renvoie un compte, avec l’en-tête `ETag`.

### 2. Création

`POST /comptes` avec `{ nomComplet, email, role, medecinId? }`

- **400**, avec `errors` par champ :
  - nom et prénoms obligatoires, 120 caractères au plus ;
  - e-mail valide, 320 caractères au plus, normalisé (espaces retirés, minuscules) ;
  - rôle parmi `Secretaire`, `Medecin` et `Admin` ;
  - `medecinId` obligatoire pour le rôle Médecin, interdit pour les autres.
- **409 `email-pris`** : l’e-mail est déjà utilisé, **sans tenir compte de la casse**, désactivés compris. La réponse porte `errors.email`.
- **409 `etat-incompatible`** : la fiche médecin est inexistante ou déjà rattachée à un autre compte. La réponse porte `errors.medecinId`.
- **201** : `{ compte, motDePasseTemporaire }`, avec les en-têtes `ETag` et `Location`.
- Le mot de passe temporaire (§ 7) est **renvoyé une seule fois**, ici. Il n’est jamais relu ni journalisé, et `doitChangerMotDePasse` vaut vrai.
- Journal : « Compte créé · mot de passe temporaire » (type `Compte`, entité `Utilisateur`, libellé = e-mail), avec le nom, l’e-mail, le rôle et la fiche rattachée.

### 3. Rattachement d’une fiche médecin

- Un compte Médecin est rattaché à **une** fiche (`Medecin.utilisateurId` ↔ `Compte.medecinId`), et une fiche a au plus un compte.
- Deux chemins :
  - créer le compte depuis la fiche (« Créer son compte », `?nouveau=1&medecin=<id>`) ;
  - rattacher une fiche sans compte à un compte Médecin existant (`PATCH { role: "Medecin", medecinId }`).
- Un changement de rôle hors Médecin **détache** la fiche ; elle redevient libre.
- Désactiver le compte ne touche ni la fiche ni ses RDV.

### 4. Changement de rôle

`PATCH /comptes/{id}` avec `{ role, medecinId? }` et `If-Match: "<version>"`

- Protections du § 6.
- Rattachement invalide → **409 `etat-incompatible`** (`errors.medecinId`).
- Le changement **révoque les sessions** du compte, qui reçoit les droits du nouveau rôle à sa reconnexion.
- Journal : « Rôle modifié », ou « Fiche médecin rattachée » si le rôle ne change pas. Les changements portent le rôle et la fiche, avant et après.

### 5. Désactivation et réactivation

`PATCH /comptes/{id}` avec `{ actif }` et `If-Match`

- **Désactivation** :
  - `desactiveLe` est renseigné, la connexion est refusée (401 générique, `regles-auth.md` § 2) et les **sessions sont révoquées** ;
  - protections du § 6 ;
  - journal : « Compte désactivé ».
- **Réactivation** :
  - jamais refusée par une protection ;
  - `desactiveLe` est effacé et le mot de passe en place redevient valable ;
  - journal : « Compte réactivé ».
- Un `actif` identique à l’actuel donne **200** sans changement, et rien n’est journalisé.

### 6. Protections : 409 `compte-protege`

Le `type` vaut `urn:clinirdv:probleme:compte-protege`, et l’extension `raison` prend l’une de ces valeurs :

| Raison | Cas |
|---|---|
| `soi-meme-desactivation` | L’Admin connecté tente de désactiver son propre compte. |
| `soi-meme-role` | L’Admin connecté tente de retirer son propre rôle Admin. |
| `soi-meme-reinitialisation` | L’Admin connecté tente de réinitialiser son propre mot de passe : il le change par la route du § 5 de `regles-auth.md`. |
| `dernier-admin` | Désactiver un Admin actif, ou lui retirer le rôle Admin, ne laisserait aucun Admin actif. |

- **Priorité** : les règles « soi-même » passent avant `dernier-admin`. Un Admin seul qui se désactive lit donc « votre propre compte ».
- Le `detail` est le message de `MESSAGES_PROTECTION`.
- **Ordre des contrôles** : 401/403 → 400 (id, `If-Match`, corps) → 404 → 409 `version-perimee` → 409 `compte-protege` → 409 rattachement → modification.

### 7. Réinitialisation du mot de passe

`POST /comptes/{id}/reinitialisation`, sans corps, avec `If-Match`

- **200** : `{ compte, motDePasseTemporaire }`. Comme à la création, ce mot de passe est renvoyé **une seule fois** et n’est jamais journalisé.
- Le mot de passe temporaire :
  - prend la forme « Baobab-4827 » (un mot et quatre chiffres, tirage cryptographique), facile à dicter ;
  - est **valable 24 h** ; passé ce délai, la connexion échoue avec le 401 générique et l’Admin doit réinitialiser de nouveau ;
  - doit être changé à la prochaine connexion.
- Toutes les **sessions du compte sont révoquées**, sans attendre l’expiration de leurs jetons.
- Protection : `soi-meme-reinitialisation`.
- Journal : « Mot de passe réinitialisé · sessions révoquées », sans le mot de passe.

## Côté front

- Services (`lib/services/comptes.ts`) : `listerComptes`, `creerCompte`, `modifierCompte(id, version, demande)` et `reinitialiserMotDePasse(id, version)`.
- Mutations non optimistes (`useCreerCompte`, `useModifierCompte`, `useReinitialiserMotDePasse`). Elles invalident les comptes, les médecins et le journal.
- **Le mot de passe temporaire reste dans l’état local de l’écran** : il n’entre jamais dans le cache TanStack ni dans l’URL. Il est affiché une fois avec « Copier », puis disparaît en quittant la page ou avec « C’est noté, masquer ».
- Les protections sont rappelées à l’écran (bouton désactivé, message), mais la décision appartient à l’API.

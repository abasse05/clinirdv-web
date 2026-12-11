# Journal d’audit — règles pour l’API .NET

Cahier des charges de la lecture du journal : « Dernières actions » du tableau de bord Admin et écran Journal d’audit (`/admin/journal`, maquettes J-Mobile, J-Bureau, BL-Journal), avec ses filtres et le détail d’une entrée.

## Contexte

- Routes BFF : `GET /api/audit?page=…&taille=…&utilisateur=…&type=…&du=…&au=…` et `GET /api/audit/{id}`, protégées par `protegerRoute` (rôle Admin), relayées vers l’API, ou servies par le magasin de démo si `AUTH_MODE=demo`.
- Règles pures partagées par la route et l’écran : `lib/audit.ts` (`lireFiltresAudit`, `filtrerAudit`), testées par `lib/audit.test.ts`.
- Le journal est en **ajout seul** : aucune route de modification ni de suppression, ni côté BFF ni côté API.

## Règles

### 1. Liste paginée et filtrée

`GET /audit?page=1&taille=20&utilisateur=u-ya&type=Modification&du=2026-12-01&au=2026-12-07`

- **200** : `PageResult<AuditEntry>` (`items`, `total`, `page`, `taillePage`), voir `lib/types.ts`. `total` compte les entrées **qui passent les filtres** (« 42 actions sur la période »).
- Tri : du **plus récent au plus ancien** (`date` décroissante).
- `page` ≥ 1 (défaut 1), `taille` de 1 à 50 (défaut 20). Hors bornes → **400**.
- Chaque entrée porte l’auteur (`utilisateur` : id, nom, rôle ; id et rôle `null` pour une tentative de connexion d’un compte inconnu), le `type`, le libellé d’`action`, l’`entite` concernée (avec un `libelle` lisible), le `poste` et l’`adresseIp` le cas échéant, et pour une modification les `changements` avant / après.
- **Filtres**, tous facultatifs et cumulables (ET) ; absents, aucun filtre :
  - `utilisateur` : identifiant du compte auteur (`[A-Za-z0-9_-]{1,64}`). Une entrée sans auteur connu (connexion refusée d’une adresse inconnue, `utilisateur.id` `null`) n’apparaît jamais avec ce filtre.
  - `type` : une valeur de `TYPES_AUDIT` (`Connexion`, `ConnexionRefusee`, `Creation`, `Modification`, `Annulation`, `Compte`, `Conflit`), casse comprise.
  - `du` et `au` : jours `AAAA-MM-JJ`, **ensemble**, bornes incluses, comptés dans le fuseau de la clinique (`Africa/Abidjan`) : une entrée de 23h59:59 le jour `au` est incluse, une entrée de 00h00 le lendemain ne l’est pas. `du` ≤ `au`, **366 jours au plus**.
- **400** (`ProblemDetails`, un `detail` par cas) : type inconnu, utilisateur mal formé, `du` sans `au` (ou l’inverse), date invalide ou inexistante (30 février), plage inversée, plus de 366 jours.
- Une page au-delà de la dernière renvoie `items: []` avec le `total` exact (pas d’erreur) : l’écran propose de revenir à la première page.

### 2. Détail d’une entrée

`GET /audit/{id}`

- **200** : l’`AuditEntry` complète, y compris `changements` et `champsInchanges`. Sert au détail `?entree=<id>` de l’écran, même quand l’entrée n’est pas dans les filtres affichés (liens du tableau de bord Admin).
- **400** : identifiant mal formé. **404** : entrée inexistante. Lecture non journalisée.

### 3. Droits

- **Admin** uniquement, pour la liste comme pour le détail. Secrétaire et Médecin → **403**. Sans jeton → **401**.
- **Lecture seule** : aucune route `POST`, `PUT`, `PATCH` ni `DELETE` sur `/audit`, même pour l’Admin. L’écran n’a aucun bouton de modification ni de suppression.

### 4. Contenu des entrées

- Jamais de mot de passe ni de jeton. Pour les données patient, le `libelle` de l’entité se limite au nom et au numéro de dossier ou à la date du RDV.
- Les actions à journaliser sont listées dans `regles-auth.md` (§ 9) pour l’authentification. Pour les RDV : création (« Création de RDV », type `Creation`, avec créneau, médecin, motif, précisions et « Rappel SMS demandé »), reprogrammation (« Reprogrammation de RDV », type `Modification`, créneau avant / après), modification de statut (« Statut → Honoré », « Statut → Absent », type `Modification`), annulation avec motif (« Annulation du RDV », type `Annulation`, avec motif, commentaire et « SMS au patient demandé »), restauration par « Annuler » du toast (« Changement de statut annulé », type `Modification`), arrivée en salle d’attente et son annulation (« Arrivée du patient », « Arrivée annulée »), conflit de créneau (409 `creneau-pris` à la création ou à la reprogrammation : « Conflit de créneau », type `Conflit`, libellé « mar. 8 déc. 10h00 déjà pris · Dr … », sans donnée patient). Détail des changements avant / après : `regles-rendez-vous.md`, § 7 à 13.
- Médecins : création et modification de fiche (« Création de fiche médecin », type `Creation` ; « Modification de fiche médecin », type `Modification`, avec les champs avant / après et les champs inchangés). Une confirmation de RDV à reprogrammer est inscrite dans l’action (« · N RDV à reprogrammer (confirmé) ») et dans une ligne qui liste les RDV : `regles-medecins.md`, § 6.
- Comptes : type `Compte`, entité `Utilisateur` dont le libellé est l’e-mail : « Compte créé · mot de passe temporaire », « Rôle modifié », « Fiche médecin rattachée », « Compte désactivé », « Compte réactivé », « Mot de passe réinitialisé · sessions révoquées », « Mot de passe changé par l’utilisateur ». **Jamais de mot de passe**, même temporaire : `regles-comptes.md`.

## Côté front

- Services (`lib/services/audit.ts`) : `dernieresActions(taille)`, `listerAudit({ utilisateur, type, du, au, page, taille })`, `lireEntreeAudit(id)`. Requêtes : `requetes.dernieresActions(6)`, `requetes.journal(…)` (page précédente gardée pendant un changement de filtre), `requetes.entreeAudit(id)` (jamais actualisée : une entrée ne change pas).
- Écran : état dans l’URL (`lireEtatJournal`, `lienJournal`), période relative à « aujourd’hui » de l’horloge du serveur (Aujourd’hui, 7 derniers jours par défaut, 30 derniers jours, Personnalisée), traduite en `du` / `au` par `plageJournal`.
- Démo : 8 entrées du 7 décembre (vitrine `/kit`) et 26 entrées plus anciennes, du 28 octobre au 5 décembre (`AUDIT_DEMO_HISTORIQUE`, `lib/demo.ts`), pour voir le regroupement par jour, la pagination et les filtres de période.
- Tests : `lib/audit.test.ts` (règles pures), `scripts/verif/tests-audit.sh` (routes, par `curl`).

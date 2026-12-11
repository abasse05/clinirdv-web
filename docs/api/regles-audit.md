# Journal d’audit — règles pour l’API .NET

Cahier des charges de la lecture du journal, pour les « Dernières actions » du tableau de bord Admin (étape 4). Les filtres et le détail complet viendront avec l’écran Journal (J-*).

## Contexte

- Route BFF : `GET /api/audit?page=…&taille=…`, protégée par `protegerRoute` (rôle Admin), relayée vers l’API, ou servie par le magasin de démo si `AUTH_MODE=demo`.
- Le journal est en **ajout seul** : aucune route de modification ni de suppression, ni côté BFF ni côté API.

## Règles

### 1. Liste paginée

`GET /audit?page=1&taille=20`

- **200** : `PageResult<AuditEntry>` (`items`, `total`, `page`, `taillePage`), voir `lib/types.ts`.
- Tri : du **plus récent au plus ancien** (`date` décroissante).
- `page` ≥ 1 (défaut 1), `taille` de 1 à 50 (défaut 20). Hors bornes → **400**.
- Chaque entrée porte l’auteur (`utilisateur` : id, nom, rôle ; id et rôle `null` pour une tentative de connexion d’un compte inconnu), le `type`, le libellé d’`action`, l’`entite` concernée (avec un `libelle` lisible), le `poste` et l’`adresseIp` le cas échéant, et pour une modification les `changements` avant / après.

### 2. Droits

- **Admin** uniquement. Secrétaire et Médecin → **403**. Sans jeton → **401**.

### 3. Contenu des entrées

- Jamais de mot de passe ni de jeton. Pour les données patient, le `libelle` de l’entité se limite au nom et au numéro de dossier ou à la date du RDV.
- Les actions à journaliser sont listées dans `regles-auth.md` (§ 9) pour l’authentification. Pour les RDV : création (« Création de RDV », type `Creation`, avec créneau, médecin, motif, précisions et « Rappel SMS demandé »), reprogrammation (« Reprogrammation de RDV », type `Modification`, créneau avant / après), modification de statut (« Statut → Honoré », « Statut → Absent », type `Modification`), annulation avec motif (« Annulation du RDV », type `Annulation`, avec motif, commentaire et « SMS au patient demandé »), restauration par « Annuler » du toast (« Changement de statut annulé », type `Modification`), arrivée en salle d’attente et son annulation (« Arrivée du patient », « Arrivée annulée »), conflit de créneau (409 `creneau-pris` à la création ou à la reprogrammation : « Conflit de créneau », type `Conflit`, libellé « mar. 8 déc. 10h00 déjà pris · Dr … », sans donnée patient). Détail des changements avant / après : `regles-rendez-vous.md`, § 7 à 13.
- Médecins : création et modification de fiche (« Création de fiche médecin », type `Creation` ; « Modification de fiche médecin », type `Modification`, avec les champs avant / après et les champs inchangés). Une confirmation de RDV à reprogrammer est inscrite dans l’action (« · N RDV à reprogrammer (confirmé) ») et dans une ligne qui liste les RDV : `regles-medecins.md`, § 6.
- Comptes : type `Compte`, entité `Utilisateur` dont le libellé est l’e-mail : « Compte créé · mot de passe temporaire », « Rôle modifié », « Fiche médecin rattachée », « Compte désactivé », « Compte réactivé », « Mot de passe réinitialisé · sessions révoquées », « Mot de passe changé par l’utilisateur ». **Jamais de mot de passe**, même temporaire : `regles-comptes.md`.

## Côté front

- Service : `dernieresActions(taille)` (`lib/services/audit.ts`), requête `requetes.dernieresActions(6)`.

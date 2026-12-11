# Scripts de vérification

Vérifications manuelles, hors build : rien ici n’est importé par l’application.

Les règles des modules purs (`lib/regles-rdv.ts`, `lib/regles-creneau.ts`, `lib/prise-rdv.ts`, `lib/patients.ts`, `lib/medecins.ts`, `lib/comptes.ts`, `lib/audit.ts`, `lib/mot-de-passe.ts`, `lib/statistiques.ts`, `lib/periodes.ts`, `lib/horloge.ts`, `lib/format.ts`, `lib/phone.ts`, `lib/navigation.ts`), la session signée et le magasin de démo sont testés par **`yarn test`** (Vitest, fichiers `*.test.ts` à côté de chaque module). Ce dossier ne garde que les tests d’API par `curl`, qui demandent un serveur lancé.

## `tests-stats.sh` — route `GET /api/statistiques/activite`

Chiffres attendus sur les données de démo (`docs/api/regles-statistiques.md`, § 4), 400, 401, 403, `Cache-Control`.

**Prérequis :**
- `.env.local` avec `AUTH_MODE=demo` et `DEMO_MAINTENANT` vide (« maintenant » = lundi 7 décembre 2026, 09h20) ;
- `yarn dev` **redémarré** après toute modification de `lib/demo.ts` : le magasin de démo reste en mémoire (`globalThis`) tant que le serveur tourne ;
- `curl` et `python3`.

```bash
scripts/verif/tests-stats.sh                        # http://localhost:3000
B=http://localhost:3001 scripts/verif/tests-stats.sh  # autre adresse (ex. yarn start -p 3001)
```

Le script se connecte avec les comptes de démonstration ; leur mot de passe est le seul utilisé, modifiable par `MOT_DE_PASSE_DEMO`. Il s’arrête (code 2) si la connexion échoue, par exemple sans `AUTH_MODE=demo`. Code de sortie 1 si un test échoue.

## `tests-patients.sh` — routes `/api/patients` et `/api/patients/{id}`

Liste et recherche (nom, téléphone, totaux, tri, pagination), fiche et `ETag`, droits (Médecin en lecture seule sur ses patients, 403 sur ceux d’un confrère), validation (téléphone de plus de 10 chiffres refusé), doublons possibles (409 `doublon-possible`, confirmation par `doublonsConfirmes`, contrôle à la modification seulement si téléphone, nom, prénoms ou date de naissance changent), `PATCH` avec `If-Match` (400, 404, 409 `version-perimee`, sans changement), journal d’audit (`docs/api/regles-patients.md`).

**Prérequis :** les mêmes que `tests-stats.sh`. Le script **crée et modifie** des dossiers (p-713, p-714) : le lancer sur un serveur fraîchement (re)démarré, et **après** `tests-stats.sh`, dont les chiffres de nouveaux patients changeraient sinon.

```bash
scripts/verif/tests-patients.sh
B=http://localhost:3001 scripts/verif/tests-patients.sh
```

## `tests-rdv.sh` — prise de RDV, reprogrammation, restauration d’un créneau repris

`POST /api/rendez-vous` (accès, validation par champ, chaque `422 creneau-invalide`, `409 creneau-pris` avec les 3 créneaux proposés et la ligne « Conflit de créneau » du journal, `409 patient-indisponible`, `201` avec `ETag`, `Location`, `creePar` et journal, RDV bout à bout, 90ᵉ jour), `GET /api/rendez-vous/{id}` (droits, 400, 404), `PATCH /api/rendez-vous/{id}/creneau` (`If-Match`, 403, 404, version périmée, `creneau-identique`, état incompatible, créneau pris sans proposer le créneau actuel, patient indisponible, `200` et journal avant → après, ancien créneau libéré, Admin) et la restauration refusée `creneau-repris` (`docs/api/regles-rendez-vous.md`, § 10, 12 à 14).

**Prérequis :** les mêmes que `tests-stats.sh`. Le script **crée, déplace et annule** des RDV : le lancer sur un serveur fraîchement (re)démarré, **après** `tests-stats.sh` et `tests-patients.sh`.

```bash
scripts/verif/tests-stats.sh && scripts/verif/tests-patients.sh && scripts/verif/tests-rdv.sh
B=http://localhost:3001 scripts/verif/tests-rdv.sh
```

## `tests-admin.sh` — fiches médecins, comptes, première connexion

Ce script couvre les routes de gestion de l’Admin.

**Fiches médecins** (`docs/api/regles-medecins.md`) :
- lecture et droits : le Médecin ne voit que sa fiche ; `a-reprogrammer` est réservé à la Secrétaire et à l’Admin ;
- création : erreurs par champ, chaque règle d’horaires, « Dr » retiré, `Location` et `ETag` ;
- `PATCH` avec `If-Match` : 400, 404, version périmée ;
- 409 `rdv-a-reprogrammer` avec la liste des RDV ; rien n’est enregistré tant que la confirmation `rdvConfirmes` est incomplète ; aucun RDV n’est annulé ;
- journal de la confirmation ; une fiche sans changement n’est pas journalisée ;
- changement de durée de créneau sans 409 ; désactivation puis réactivation.

**Comptes** (`docs/api/regles-comptes.md`) :
- liste sans aucun secret ;
- création : 400 ; 409 `email-pris` (casse ignorée, comptes désactivés compris) ; fiche déjà rattachée ; mot de passe temporaire renvoyé une seule fois et absent du journal ;
- protections `soi-meme-*` ;
- désactivation et réactivation, avec révocation des sessions ;
- changement de rôle avec rattachement et détachement de la fiche.

**Première connexion** (`docs/api/regles-auth.md`, § 4, 5 et 8) :
- 403 `mot-de-passe-a-changer` et redirection des pages ;
- règles du nouveau mot de passe, 204 avec cookie renouvelé ;
- réinitialisation : sessions révoquées, `/connexion?expiree=1`.

La protection `dernier-admin` ne peut pas se produire par l’API : l’auteur de la requête est lui-même un Admin actif. Elle est testée par `yarn test` (`lib/comptes.test.ts`).

**Prérequis :**
- les mêmes que `tests-stats.sh` ;
- le script **modifie des fiches et des comptes** (horaires de Dr Bamba, Dr Kambiré désactivé puis réactivé et doté d’un compte, rôle de Brou Rachelle, mots de passe) : le lancer sur un serveur fraîchement (re)démarré, **après** les trois autres.

```bash
scripts/verif/tests-stats.sh && scripts/verif/tests-patients.sh && scripts/verif/tests-rdv.sh && scripts/verif/tests-admin.sh
B=http://localhost:3001 scripts/verif/tests-admin.sh
```

## `tests-audit.sh` — journal d’audit

Routes `GET /api/audit` et `GET /api/audit/{id}` (`docs/api/regles-audit.md`) :
- droits : Admin seul (401, 403 pour la Secrétaire et le Médecin), `Cache-Control: no-store` ;
- lecture seule : `POST`, `PATCH`, `DELETE` → 405 ;
- chaque paramètre invalide → 400 (taille, page, type, utilisateur, `du` sans `au`, date inexistante, plage inversée, plus de 366 jours ; 366 jours acceptés) ;
- filtres et bornes : un jour seul, changement de mois, dimanche vide, type, utilisateur (jamais d’auteur `null`), filtres combinés, tri décroissant ;
- pagination : `total` filtré, dernière page partielle, page au-delà vide, pages sans recouvrement ;
- détail : avant / après et champs inchangés, entrée ancienne, 404, 400 ;
- aucun mot de passe dans le journal.

**Prérequis :** les mêmes que `tests-stats.sh`. Lecture seule : les chiffres portent sur les entrées antérieures au 7 décembre (`AUDIT_DEMO_HISTORIQUE`), que les autres scripts ne changent pas. Il peut passer à n’importe quel moment.

```bash
scripts/verif/tests-audit.sh
```

## `tests-compte.sh` — écran Compte

`GET /api/auth/compte` et changement volontaire du mot de passe, `POST /api/auth/mot-de-passe` avec `{ actuel, nouveau }` (`docs/api/regles-auth.md`, § 5 et 11) :
- compte connecté : id, nom, e-mail, rôle, rien d’autre, toujours celui de la session ;
- 403 sans `Origin`, 401 sans cookie ;
- `errors.actuel` (absent, vide, faux, prioritaire sur « identique ») et `errors.nouveau` (règles, identique à l’actuel) ;
- 204 : cookie renouvelé, autre session révoquée, ancien mot de passe refusé, nouveau accepté, journal sans mot de passe ; puis retour au mot de passe de démo ;
- blocage : après 5 mots de passe actuels faux, 429 avec `Retry-After`, connexion du compte bloquée aussi.

**Prérequis :** les mêmes que `tests-stats.sh`. Le script change le mot de passe de Tanoh Fabienne (puis le remet) et **bloque Dr Yao Kouadio 15 minutes** : le lancer **en dernier**, sur un serveur fraîchement (re)démarré.

## Ordre complet, sur un serveur neuf

```bash
# export B=http://localhost:3001   # autre adresse (par défaut : http://localhost:3000)
scripts/verif/tests-stats.sh && scripts/verif/tests-patients.sh && scripts/verif/tests-rdv.sh \
  && scripts/verif/tests-admin.sh && scripts/verif/tests-audit.sh && scripts/verif/tests-compte.sh
```

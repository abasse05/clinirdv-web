# Scripts de vérification

Vérifications manuelles, hors build : rien ici n’est importé par l’application.

Les règles des modules purs (`lib/regles-rdv.ts`, `lib/regles-creneau.ts`, `lib/prise-rdv.ts`, `lib/patients.ts`, `lib/statistiques.ts`, `lib/periodes.ts`, `lib/horloge.ts`, `lib/format.ts`, `lib/phone.ts`, `lib/navigation.ts`), la session signée et le magasin de démo sont testés par **`yarn test`** (Vitest, fichiers `*.test.ts` à côté de chaque module). Ce dossier ne garde que les tests d’API par `curl`, qui demandent un serveur lancé.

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

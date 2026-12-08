# Scripts de vérification

Vérifications manuelles, hors build : rien ici n’est importé par l’application.

## `purs.ts` — fonctions pures (vue d’ensemble Admin)

`evolution` (dont la règle « Mois en cours »), taux d’annulation, formats (`formatPeriode`, `formatPourcentage`, `formatVariation`), périodes (`plagePeriode`, `decalerPeriode`) et semaine ISO.

```bash
node_modules/.bin/jiti scripts/verif/purs.ts
```

Aucun serveur nécessaire. Code de sortie 1 au premier écart.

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

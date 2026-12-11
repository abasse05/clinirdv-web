# CliniRdv — front Next.js

Application de prise de rendez-vous de la **Clinique Les Palmiers – Cocody**.
Ce dépôt contient le front et son serveur intermédiaire (BFF) : Next.js 16 (App Router), React 19, Tailwind CSS v4, TypeScript strict.
Il sera branché sur une API .NET 10 (JWT, PostgreSQL). En attendant, un **mode démo** sert des données réalistes depuis un magasin en mémoire, côté serveur.

| Rôle | Ce qu’il voit |
|---|---|
| **Secrétaire** | Patients et rendez-vous de tous les médecins, prise de RDV |
| **Médecin** | Son agenda et ses patients uniquement |
| **Admin** | Tout, plus les médecins, les comptes et le journal d’audit |

Écrans livrés :
- connexion et première connexion ;
- tableaux de bord des trois rôles ;
- agenda (jour, semaine) ;
- patients (liste, fiche, création, modification) ;
- prise de RDV en cinq étapes et reprogrammation ;
- administration (médecins, comptes) ;
- journal d’audit ;
- compte (thème, mot de passe, déconnexion) ;
- pages 404 et d’erreur.

Le kit de composants est présenté sur `/kit` et `/kit/metier`.

## Installation

Prérequis : **Node.js 22.12 ou plus** (`.nvmrc`) et **Yarn 4** (version fixée par `packageManager` dans `package.json`, activée par Corepack). N’utilisez ni `npm` ni `npx` : `yarn dlx` les remplace.

```bash
corepack enable          # une fois par machine : active la version de Yarn du projet
yarn                     # installe les dépendances (nodeLinker: node-modules)
cp .env.example .env.local
yarn dev                 # http://localhost:3000
```

### Variables d’environnement (`.env.local`)

| Variable | Rôle |
|---|---|
| `SESSION_SECRET` | Secret de signature du cookie de session, 32 caractères minimum. Générer : `openssl rand -base64 48`. |
| `API_URL` | URL de l’API .NET, lue **côté serveur uniquement**. |
| `AUTH_MODE` | `demo` active les comptes et le magasin de démonstration (**développement uniquement**). Vide : toute connexion est refusée tant que l’API n’est pas branchée. |
| `DEMO_MAINTENANT` | Facultative, mode démo seulement : fige « maintenant » à un autre instant que le lundi 7 décembre 2026, 09h20 (ex. `2026-12-12T09:00:00Z`, journée vide). |
| `APP_ORIGIN` | Facultative : origine publique exacte (ex. `https://rdv.lespalmiers.ci`), comparée à l’en-tête `Origin` des requêtes d’écriture. |

Aucune variable `NEXT_PUBLIC_` : ni l’URL de l’API ni la session ne passent par le navigateur.

### Comptes de démonstration (`AUTH_MODE=demo`)

| Rôle | Nom | E-mail | Mot de passe |
|---|---|---|---|
| Secrétaire | Yapi Adjoua | `secretariat@lespalmiers.ci` | `Palmiers2026!` |
| Médecin | Dr N’Guessan Paul | `n.paul@lespalmiers.ci` | `Palmiers2026!` |
| Admin | Kouadio Serge | `s.kouadio@lespalmiers.ci` | `Palmiers2026!` |
| Médecin, mot de passe temporaire à changer | Dr Koné Mariam | `m.kone@lespalmiers.ci` | `Baobab-4827` |

Le magasin de démo vit en mémoire : il est **remis à zéro à chaque redémarrage** du serveur. « Maintenant » est figé au lundi 7 décembre 2026, 09h20.

## Vérifier

```bash
yarn test         # Vitest : règles pures (lib/*.test.ts), session, magasin de démo
yarn lint         # ESLint (next core-web-vitals + typescript + règles maison : couleurs et typo)
yarn typecheck    # tsc --noEmit
yarn build        # build de production (puis yarn start)
```

Tests d’API par `curl`, sur un serveur **neuf** lancé avec `AUTH_MODE=demo` et `DEMO_MAINTENANT` vide (ils modifient le magasin, d’où l’ordre) :

```bash
scripts/verif/tests-stats.sh && scripts/verif/tests-patients.sh && scripts/verif/tests-rdv.sh \
  && scripts/verif/tests-admin.sh && scripts/verif/tests-audit.sh && scripts/verif/tests-compte.sh
```

Autre adresse : `B=http://localhost:3001 scripts/verif/…`. Détail de chaque script : [`scripts/verif/README.md`](scripts/verif/README.md).

Avant de déclarer un écran terminé : les quatre commandes ci-dessus, les scripts `curl`, puis une vérification dans les deux thèmes (Terracotta, Bleu médical), sur mobile (375 px) et sur ordinateur (1280 px).

## Structure

```
app/
  (auth)/            connexion, première connexion (nouveau mot de passe)
  (app)/             écrans connectés : accueil (tableaux de bord), agenda, patients,
                     rendez-vous/nouveau, admin/{medecins,comptes,journal}, compte, acces-refuse
  api/               routes BFF /api/... : session et rôle vérifiés, relais vers l’API ou magasin de démo
  kit/               vitrine du kit (/kit, /kit/metier)
  not-found.tsx, error.tsx, global-error.tsx
  fonts/             polices locales (Bricolage Grotesque, Figtree) et leurs licences
  globals.css        jetons de couleur, de typographie et de rayon des deux thèmes
components/          kit maison : ui, layout, rdv, audit, stats, brand, icons, theme, horloge, query, session
lib/
  *.ts               règles pures, testées à côté (*.test.ts) : format, horloge, agenda, regles-rdv, audit…
  services/          un appel par cas d’usage, via lib/api.ts (chemins /api/... seulement)
  query/             TanStack Query : clés, requêtes et mutations partagées
  server/            côté serveur uniquement : session signée, en-têtes de sécurité, relais API, démo
docs/
  api/               règles à respecter par l’API .NET, une page par domaine (regles-*.md)
  maquettes/         prototype (planches C-*, P-*, R-*, M-*, AD-*, G-*, J-*, BL-*, E-Etats)
  finitions.md       écarts mineurs acceptés avec les maquettes, et piste de correction
scripts/verif/       tests d’API par curl
proxy.ts             CSP à nonce, redirections optimistes selon la session et le rôle
```

Les règles côté API sont dans [`docs/api/`](docs/api/) :
- [authentification](docs/api/regles-auth.md) ;
- [rendez-vous](docs/api/regles-rendez-vous.md) ;
- [patients](docs/api/regles-patients.md) ;
- [médecins](docs/api/regles-medecins.md) ;
- [comptes](docs/api/regles-comptes.md) ;
- [journal d’audit](docs/api/regles-audit.md) ;
- [statistiques](docs/api/regles-statistiques.md) ;
- [en-têtes de sécurité](docs/api/regles-securite-http.md).

## Principes

- **Sécurité :** le JWT n’est jamais lisible par le JavaScript du navigateur. Il reste dans un cookie `httpOnly`, `Secure`, `SameSite`, posé par le serveur Next.js. Le navigateur n’appelle que les routes `/api/...`, et chacune revérifie la session, le rôle et l’origine. Une CSP à nonce s’applique sur toutes les pages, avec `no-store` sur les écrans connectés.
- **Design :** uniquement les jetons de `app/globals.css` (couleurs, treize tailles de texte, rayons), dans deux thèmes, Terracotta et Bleu médical. Aucune librairie d’interface externe : les composants, les icônes et les polices sont maison. Le mobile passe d’abord (barre d’onglets), avec une barre latérale à partir de 1024 px.
- **Accessibilité :**
  - cibles tactiles de 44 px minimum ;
  - focus visible et contrastes AA ;
  - un statut est toujours signalé par une couleur, une icône et un libellé ;
  - respect de `prefers-reduced-motion`.
- **Conventions détaillées** (dates, téléphones, horloge, réseau, tests, méthode de travail) : [`CLAUDE.md`](CLAUDE.md).

## Licences

Polices sous SIL Open Font License 1.1 : voir `app/fonts/LICENCES.md`.

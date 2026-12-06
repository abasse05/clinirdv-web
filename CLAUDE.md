# CliniRdv — consignes pour Claude

@AGENTS.md

## Projet

Front Next.js de prise de rendez-vous pour la **Clinique Les Palmiers – Cocody**, branché sur une API .NET 10 (JWT, PostgreSQL).
- **Secrétaire** : patients et RDV de tous les médecins.
- **Médecin** : son agenda et ses patients uniquement.
- **Admin** : tout, plus les comptes, les médecins et le journal d'audit.

Statuts de RDV (`StatutRdv` dans `lib/types.ts`) : `Planifie`, `Honore`, `Annule` (motif obligatoire, `MOTIFS_ANNULATION`), `Absent`.

## Stack

Next.js 16.5 (App Router, Turbopack), React 19, Tailwind CSS v4 (configuration en CSS, pas de `tailwind.config`), TypeScript 5.9 strict.
Aucune librairie d'interface externe : composants, icônes (`components/icons/Icon.tsx`) et polices (`app/fonts/`, `next/font/local`) sont maison. Ne jamais ajouter shadcn, Radix, Heroicons, Google Fonts ou équivalent.
Next 16 diffère de Next 13–15 : lire `node_modules/next/dist/docs/` avant d'utiliser une API Next.

## Commandes

Yarn 4 uniquement (`packageManager` dans `package.json`, `nodeLinker: node-modules`). Jamais `npm` ni `npx` : utiliser `yarn dlx`.
Node 22.12 ou plus (`.nvmrc`).

```bash
yarn              # installer
yarn dev          # http://localhost:3000 (kit : /kit et /kit/metier)
yarn build        # build de production
yarn typecheck    # tsc --noEmit
yarn lint         # ESLint (next core-web-vitals + typescript)
```

Variables d'environnement : copier `.env.example` en `.env.local` (`SESSION_SECRET`, `API_URL`, `AUTH_MODE`, `APP_ORIGIN` facultative). Jamais de variable `NEXT_PUBLIC_` pour l'API ou la session.

## Règles de design (non négociables)

**Couleurs : uniquement les jetons de `app/globals.css`.** Aucun hex, `rgb()` ni couleur Tailwind par défaut (`bg-blue-500`, `text-gray-700`…). Une nouvelle couleur = un nouveau jeton, ajouté dans les deux thèmes, après accord.
S'utilisent comme utilitaires Tailwind (`bg-*`, `text-*`, `border-*`, `ring-*`…) :

| Rôle | Jetons |
|---|---|
| Fonds et textes | `fond`, `surface`, `lin`, `filet`, `encre`, `texte-2`, `texte-3` |
| Structure (barre latérale, en-têtes) | `structure`, `sur-structure`, `structure-texte-2` |
| Action (boutons, liens) | `action`, `sur-action`, `action-fonce` |
| Accent | `accent`, `accent-pale`, `accent-pale-texte` |
| Danger et succès | `danger`, `danger-pale`, `danger-texte`, `succes-pale` |
| Statuts RDV | `planifie-bg`/`-fg`, `honore-bg`/`-fg`, `annule-bg`/`-fg`, `absent-bg`/`-fg` |

Autres jetons : rayons `rounded-champ`, `rounded-bouton`, `rounded-carte`, `rounded-panneau` ; polices `font-titre` (Bricolage) et `font-sans` (Figtree) ; animation `animate-pulse-doux`. `--logo-fond`, `--logo-trait` et `--logo-pavillon` sont réservés à `components/brand/Logo.tsx`.
Écarts tolérés, déjà présents dans le kit : voiles `bg-white/10` et `bg-white/15` sur fond `structure`, pastille `bg-white` du `Switch`, pastilles hex de `ThemeSwitcher`. Ne pas les reproduire, ne pas les corriger sans demande.
Vérifié par la règle ESLint `clinirdv/pas-de-couleur-en-dur`.

**Réutiliser le kit, ne rien dupliquer.** Avant de créer quoi que ce soit, chercher dans :
- `components/ui` : `Button` (variantes `principal`, `structure`, `secondaire`, `danger`, `danger-contour`, `fantome`), `Field`, `Input`/`PasswordInput`/`SearchInput`/`Textarea`/`Select`, `PhoneInput`, `Switch`, `RadioCards`, `Segmented`/`Chip`, `Stepper`, `Dialog`, `Avatar`, `StatusBadge`, `Spinner`, `EmptyState`/`ErrorState`/`Skeleton`/`SkeletonList`, `useToast`
- `components/rdv` : `AppointmentCard`, `AppointmentCell`, `NextPatientCard`, `FreeSlot`, `NowLine`, `DayStrip`, `SlotPicker`, `SlotConflict`, `AppointmentActions`, `CancelDialog`
- `components/layout` : `AppShell`, `Sidebar`, `TabBar`
- `components/audit` : `AuditRow`, `AuditDiff`, `AuditTypeIcon`
- `components/brand` : `Logo`, `LogoMark`, `BandeTissee`, `Zigzag`, `TrianglesVides`
- `components/theme` : `ThemeProvider`/`useTheme`, `ThemeSwitcher`
- `components/icons/Icon.tsx` : `<Icon name="…" />` (liste dans `ICON_NAMES`)

Les pages `/kit` et `/kit/metier` montrent chaque composant en situation. **Si un besoin n'est pas couvert, me le signaler avant de créer un composant ou un style.** Ne jamais inventer un nouveau style.

**Deux thèmes** : Terracotta (défaut) et Bleu médical, pilotés par `<html data-theme="terracotta|bleu">`. Tout écran doit fonctionner dans les deux, à vérifier avec `ThemeSwitcher`.

**Mobile d'abord** : barre d'onglets en bas sur mobile (`TabBar`), barre latérale à partir de 1024 px (`lg:`). La navigation par rôle vient de `lib/navigation.ts`.

**Accessibilité** : un statut est toujours signalé par couleur + icône + libellé (`StatusBadge`), cibles tactiles d'au moins 44 px, contrastes AA, focus visible (déjà global), respect de `prefers-reduced-motion`. Une icône seule porte un `label`.

**Motif tissé** (`BandeTissee`, `Zigzag`, `TrianglesVides`) : uniquement en en-têtes, séparateurs et états vides. Jamais en fond plein ni derrière du texte.

## Conventions de code

- **Textes d'interface en français**, avec apostrophe typographique (`’`) et points de suspension `…`.
- **Dates et heures** : uniquement via `lib/format.ts` (fuseau `Africa/Abidjan`, `formatDateLongue`, `formatHeure`, `formatPlage`, `formatRelatif`, `formatAge`, `nomPatient`, `nomMedecin`…). Jamais de `toLocaleString` direct.
- **Téléphones** : via `lib/phone.ts`. Stockage en E.164 `+225…` (`toE164`), 10 chiffres, préfixes 01, 05, 07, 21, 25, 27 (`phoneError`, `isValidPhone`), affichage avec `formatLocal`/`formatInternational`. Saisie avec `PhoneInput`.
- **Réseau** : les écrans appellent `lib/services/*`, qui seuls utilisent `lib/api.ts` (`api<T>()`, `ApiError`, `messageErreur()`). Aucun `fetch` dans les composants.
- **Types** : `lib/types.ts`, alignés sur l'API. Listes `as const` + type dérivé (`STATUTS_RDV` → `StatutRdv`), libellés dans des `Record` (`ROLE_LIBELLES`, `MOTIF_ANNULATION_LIBELLES`).
- **Démo** : `lib/demo.ts` n'est importé que par `/kit` et par les implémentations de démonstration dans `lib/services/*`. Un écran n'importe jamais `lib/demo.ts` directement.
- **Classes** : assembler avec `cn()` (`lib/cn.ts`).
- **Imports** : alias `@/` (`@/components/ui/Button`, `@/lib/format`).
- **Nommage** : un fichier PascalCase par famille de composants (`AppointmentCard.tsx` exporte aussi `FreeSlot`, `NowLine`) ; exports nommés, pas d'`export default` sauf pour les fichiers spéciaux de Next (`page`, `layout`…). Composants en anglais, domaine et props en français (`statut`, `rdv`, `creneaux`, `onValueChange`). Valeurs d'énumération sans accents (`Planifie`, `Secretaire`).
- **Client / serveur** : `"use client"` seulement sur les composants interactifs ; les pages restent des composants serveur tant que possible.
- **Champs de saisie** : `forwardRef`, et les libellés, aides et erreurs passent par `Field`.

## Données et état

- Les écrans obtiennent leurs données uniquement via `lib/services/*` (premier service : `auth.ts`) : une fonction par cas d'usage, typée avec `lib/types.ts`. En phase démo, les services renvoient les données de `lib/demo.ts` avec un léger délai simulé et reproduisent les erreurs de l'API (401, 403, 409 avec `creneauxProposes`). Au branchement, seul l'intérieur des services changera.
- Filtres, date, vue, recherche et pagination : dans les paramètres d'URL (`searchParams`), pas dans un état React.
- Session (utilisateur, rôle) : un Context alimenté par le serveur, sans jamais de jeton. Thème : `ThemeProvider`.
- État local d'un écran : `useState`, ou `useReducer` pour les parcours en plusieurs étapes.
- Pas de Redux ni de Zustand. TanStack Query sera ajouté au branchement de l'API, pas avant.

## Contrat avec l'API .NET 10 (à venir)

- JSON en camelCase, énumérations en chaînes (`Planifie`, `Secretaire`…).
- Erreurs au format `ProblemDetails` (type dans `lib/types.ts`).
- **401** : session expirée, retour à la connexion. **403** : accès refusé (`ErrorState`).
- **409** : soit un créneau pris (`creneauxProposes`, affiché avec `SlotConflict`), soit un conflit de version (`version` = jeton de concurrence de `RendezVous`).
- Comptes jamais supprimés, seulement désactivés. Journal d'audit en ajout seul : aucune modification ni suppression côté interface.

## Sécurité (non négociable)

- Le JWT n'est **jamais** accessible au JavaScript du navigateur. Il est stocké dans des cookies `httpOnly`, `Secure`, `SameSite`, posés par le serveur Next.js.
- Modèle **BFF** : le navigateur appelle uniquement les routes Next.js `/api/...` (route handlers), qui lisent le cookie et transmettent la requête à l'API .NET. L'URL de l'API .NET reste côté serveur (pas de `NEXT_PUBLIC_`).
- Jamais de jeton dans `localStorage`, `sessionStorage`, un état React, un contexte ou une URL.
- Masquer un élément selon le rôle relève de l'ergonomie, pas de la sécurité : les droits sont vérifiés par l'API (403).
- Aucune donnée patient ni aucun jeton dans les logs, la console ou les messages d'erreur.
- **Session** : uniquement dans `lib/server/session.ts` (`server-only`) : `ouvrirSession`, `lireSession`, `fermerSession`, `exigerRole`. Cookie `clinirdv_session` (httpOnly, Secure, SameSite=Lax, 8 h), signé en HMAC-SHA256 avec `SESSION_SECRET`. Au branchement de l'API, seul l'intérieur de ce fichier change. Côté client, `useSession()` (`components/session/SessionProvider.tsx`) ne donne que l'id, le nom et le rôle.
- **Navigateur** : `api()` (`lib/api.ts`) n'appelle que des chemins relatifs `/api/...`, sans jeton ; sur un 401, retour à `/connexion?retour=…`. L'appel à l'API .NET (`API_URL`, `Bearer`) passe par `lib/server/relais-api.ts`, côté serveur uniquement.
- **Pages** : `proxy.ts` ne fait que des vérifications optimistes (cookie lu, redirections vers `/connexion` ou `/acces-refuse` selon `ACCES` de `lib/navigation.ts`). Les layouts revérifient : `lireSession` dans `app/(app)/layout.tsx`, `exigerRole` pour les sections réservées (`admin/`, `rendez-vous/nouveau/`).
- **Routes `/api/...`** : `proxy.ts` ne couvre pas `/api/*`. Chaque route handler `/api/...` vérifie lui-même la session et le rôle avec `protegerRoute` (`lib/server/http.ts`), qui répond 401/403 en ProblemDetails, sans redirection, et contrôle l'en-tête `Origin` (`origineAutorisee`) pour POST/PUT/PATCH/DELETE. `exigerRole` redirige : il est réservé aux pages et layouts.
- **Redirections** : un paramètre `retour` passe toujours par `cheminRetourSur()` (chemin interne uniquement, pas de redirection ouverte).
- **Mode démo** : les comptes de démonstration ne fonctionnent qu'avec `AUTH_MODE=demo`. Jamais en production (avertissement au démarrage dans `instrumentation.ts`).

## Méthode de travail

- Un écran à la fois, en suivant le prototype (planches `C-*`, `P-*`, `R-*`, `M-*`, `AD-*`, `G-*`, `J-*`, `BL-*`, `E-Etats`).
- **Toujours proposer un plan avant de coder** : composants du kit réutilisés, besoins non couverts, fichiers touchés.
- Prévoir les états chargement / vide / erreur / hors connexion (`SkeletonList`, `EmptyState`, `ErrorState`, `messageErreur`).
- Avant de déclarer une tâche terminée : `yarn lint`, `yarn typecheck`, `yarn build`, puis vérification dans les deux thèmes, sur mobile et sur ordinateur.

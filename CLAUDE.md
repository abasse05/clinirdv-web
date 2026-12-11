# CliniRdv — consignes pour Claude

## Langue

Toujours répondre en français : plans, comptes rendus, questions, messages de commit et commentaires de code. Les identifiants, noms de fichiers et commandes restent tels quels.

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
yarn test         # Vitest, une passe (fichiers *.test.ts à côté des modules)
yarn test:watch   # Vitest en continu
```

Variables d'environnement : copier `.env.example` en `.env.local` (`SESSION_SECRET`, `API_URL`, `AUTH_MODE`, `APP_ORIGIN` facultative, `DEMO_MAINTENANT` facultative et lue seulement en mode démo). Jamais de variable `NEXT_PUBLIC_` pour l'API ou la session.

## Règles de design (non négociables)

**Couleurs : uniquement les jetons de `app/globals.css`.** Aucun hex, `rgb()` ni couleur Tailwind par défaut (`bg-blue-500`, `text-gray-700`…). Une nouvelle couleur = un nouveau jeton, ajouté dans les deux thèmes, après accord.
S'utilisent comme utilitaires Tailwind (`bg-*`, `text-*`, `border-*`, `ring-*`…) :

| Rôle | Jetons |
|---|---|
| Fonds et textes | `fond`, `surface`, `lin`, `filet`, `encre`, `texte-2`, `texte-3` |
| Structure (barre latérale, en-têtes) | `structure`, `sur-structure`, `structure-texte-2` |
| Voiles sur fond structure (pastilles, survols, blocs) | `voile` (10 %), `voile-fort` (16 %) : uniquement posés sur `structure`, contraste AA vérifié pour `sur-structure`, `structure-texte-2` et `accent-pale` |
| Action (boutons, liens) | `action`, `sur-action`, `action-fonce` |
| Accent | `accent`, `accent-pale`, `accent-pale-texte` |
| Danger et succès | `danger`, `danger-pale`, `danger-texte`, `succes-pale` |
| Statuts RDV | `planifie-bg`/`-fg`, `honore-bg`/`-fg`, `annule-bg`/`-fg`, `absent-bg`/`-fg` |

Autres jetons : rayons `rounded-champ` (16), `rounded-bouton` (16), `rounded-carte` (20), `rounded-bloc` (24, tuiles `StatTile` et carte `NextPatientCard disposition="entete"`), `rounded-panneau` (28), `rounded-entete` (32, bas des en-têtes mobiles sur fond structure : `rounded-b-entete` dans `DashboardHero` et l'écran de connexion) — pour un rayon de maquette, prendre le jeton le plus proche si l'écart est de 2 px au plus ; au-delà, s'il revient sur plusieurs planches, proposer un nouveau jeton plutôt qu'une valeur arbitraire ; polices `font-titre` (Bricolage) et `font-sans` (Figtree) ; animation `animate-pulse-doux`. `--logo-fond`, `--logo-trait` et `--logo-pavillon` sont réservés à `components/brand/Logo.tsx`.
Écarts tolérés, déjà présents dans le kit : pastille `bg-white` du `Switch`, pastilles hex de `ThemeSwitcher`. Ne pas les reproduire, ne pas les corriger sans demande. Pour un voile sur fond `structure`, utiliser `bg-voile` ou `bg-voile-fort`, jamais `bg-white/…`.
Exception pour les **fichiers d'icône uniquement** (`app/icon.svg`, `app/apple-icon.png`) : copies statiques du `LogoMark` aux couleurs Terracotta écrites en dur (`--logo-fond`, `--logo-trait`, `--logo-pavillon`), car un fichier statique ne lit pas les variables CSS. Si ces jetons changent, régénérer les deux fichiers. Aucune autre couleur en dur.
Vérifié par la règle ESLint `clinirdv/pas-de-couleur-en-dur`.

**Typographie : uniquement l'échelle de `app/globals.css`.** Treize jetons nommés par rôle, chacun avec son interligne (et son espacement pour les grands titres), présentés sur `/kit` (section « Typographie ») :

| Jeton | Taille / interligne | Usage |
|---|---|---|
| `text-mini` | 11 / 1.5 | libellés de la barre d'onglets, compteurs, badge compact (`StatusBadge sm`, `ArrivalBadge`), jours de `DayStrip`, histogramme et `StatTile sm` (mobile) |
| `text-detail` | 13 / 1.5 | texte secondaire : aides et erreurs, lignes sous un nom, dates en sous-titre, badges, libellés de tuile et en majuscules |
| `text-corps` | 15 / 1.5 | texte courant et par défaut (`body`), boutons, libellés de champ, messages, navigation, noms et heures en liste |
| `text-saisie` | 16 / 1.5 | champs de saisie uniquement (`fieldClasses`, `PhoneInput`) : sous 16 px, Safari iOS zoome au toucher d'un champ |
| `text-titre-carte` | 18 / 1.25 | nom de `NextPatientCard disposition="compacte"` (avec `text-balance`) ; noms et heures en liste de l'Agenda |
| `text-titre-section` | 21 / 1.25 | titres de section (mobile et ordinateur), de `Dialog`, d'état vide ou d'erreur, nom en carte (`entete`, `empilee` mobile), numéro de jour, chiffre de `StatTile sm` et de `BarList` |
| `text-titre-ecran` | 28 / 1.1 | titre d'écran mobile, salutation de `DashboardHero`, nom mis en avant |
| `text-chiffre` | 32 / 1.1 | heure ou chiffre dans une carte (prochain patient, plage horaire, `StatTile lg` mobile) |
| `text-chiffre-tuile` | 42 / 1 | chiffre de `StatTile md` et `xl` (mobile) |
| `text-titre-page` | 42 / 1.05, −0.02em | titre d'écran sur ordinateur |
| `text-chiffre-grand` | 48 / 1 | chiffre de `StatTile lg` sur ordinateur (`lg:text-chiffre-grand`, AD-Bureau) |
| `text-affiche` | 56 / 0.95, −0.02em | accroche : titre de connexion, chiffre de `DashboardHero` |
| `text-chiffre-geant` | 64 / 1 | total du jour, heure de `NextPatientCard` colonnes, `StatTile xl` (ordinateur) |

- Titres, heures et chiffres en `font-titre` ; le reste en `font-sans`. Une taille qui change sous 1024 px : un jeton et le préfixe `lg:` (`text-chiffre-tuile lg:text-chiffre-geant`).
- Libellé en majuscules : `text-detail font-bold uppercase tracking-wider` (pas de jeton propre).
- **Un nom de patient n'est jamais tronqué, nulle part** (listes, cartes, détail, journal d'audit, assistant) : ni `truncate` ni `line-clamp`, mais `break-words` (mot trop long) et `min-w-0` dans une rangée flex ou une grille. Dans une liste, la ligne s'agrandit (`min-h-*`, jamais de hauteur fixe) et le nom passe à la ligne avec un interligne serré (`leading-tight`). Les informations secondaires (motif, médecin, commentaire) peuvent rester tronquées.
- **Nom en `text-titre-ecran`, `text-titre-section` ou `text-titre-carte`** (cartes `NextPatientCard`, détail d'un RDV) : interligne du jeton (1.1 / 1.25), donc sans `leading-*`, et `text-balance` pour deux lignes équilibrées. `NextPatientCard disposition="colonnes"` s'empile quand la carte fait moins de 508 px (container query `@container` / `@md:`, 28rem de contenu) ; au-dessus, un nom exceptionnellement long (quatre prénoms ou plus) peut prendre trois lignes, entier. Exemples à nom long dans `/kit/metier`.
- **Un numéro de téléphone n'est jamais coupé, nulle part** (cartes, détail, listes, journal, kit) : `whitespace-nowrap` sur le numéro seul (`<span className="whitespace-nowrap">{formatInternational(…)}</span>`), jamais sur toute la ligne de détail, qui passe à la ligne avant le numéro. Une valeur venue des données (journal d'audit) se reconnaît avec `estTelephoneAffiche` (`lib/phone.ts`). Dans un texte produit par `lib/` (message d'erreur), le numéro s'écrit en espaces insécables (`\u00a0`).
- Une classe `leading-*` ou `tracking-*` standard posée à côté l'emporte sur le jeton (`leading-none` pour un chiffre seul, `leading-tight` pour un titre sur plusieurs lignes).
- **Règle des 2 px** : une taille de maquette se ramène au jeton le plus proche si l'écart est de 2 px au plus. Au-delà, proposer un jeton justifié (rôle, planches concernées) plutôt qu'une valeur arbitraire, après accord. Pas plus de treize jetons sans en discuter.
- L'échelle par défaut de Tailwind est désactivée (`--text-*: initial` dans `app/globals.css`) : `text-xs`, `text-sm`, `text-base`… `text-9xl` n'existent plus. Le texte sans classe de taille hérite de `text-corps` (posé sur `body`).
- Jamais de `text-[Npx]`, `leading-[…]` ni `tracking-[…]`, kit compris. Seule exception, hors classes : `Logo.tsx` calcule son `style={{ fontSize }}` à partir de sa prop `size`.

Vérifié par la règle ESLint `clinirdv/pas-de-typo-arbitraire` (tailles standard et valeurs arbitraires).

**Réutiliser le kit, ne rien dupliquer.** Avant de créer quoi que ce soit, chercher dans :
- `components/ui` : `Button` (variantes `principal`, `structure`, `secondaire`, `contour`, `danger`, `danger-contour`, `fantome` ; tailles `sm` 44 px, `md` 48 px, `lg` 56 px ; `buttonTon` pour les couleurs seules), `Field`, `Input`/`PasswordInput`/`SearchInput`/`Textarea`/`Select` et `PhoneInput` (texte en `text-saisie`), `Switch`, `RadioCards`, `Segmented`/`Chip` (44 px), `Stepper`, `Dialog`, `Avatar` (`variante="profil"` pour l'utilisateur connecté), `StatusBadge`, `StatTile` (tuile d'indicateur : tons `structure`, `surface`, `accent-pale`, `danger-pale`, `voile` — ce dernier sur fond `structure` seulement ; tailles `md` / `sm` chiffre puis libellé, `lg` / `xl` libellé en haut avec `complement` sur la ligne du chiffre et `detail` dessous, plus petites sous 1024 px), `Spinner`, `EmptyState`/`ErrorState`/`Skeleton`/`SkeletonList`, `Notice` (tons `info`, `erreur`, `hors-ligne`), `useToast`
- `components/rdv` : `AppointmentCard` (`disposition` `carte` / `colonnes` / `compacte`, `colonnes` + `point="motif"` sans colonne médecin ; `ArrivalBadge` si `arriveLe` ; `texte="titre-carte"` pour les listes de l’Agenda, aussi sur `FreeSlot`), `AppointmentCell`, `NextPatientCard` (`disposition` `empilee` / `colonnes` / `compacte` / `entete` — carte-lien de l'en-tête mobile du médecin, avec `href` ; `titre`, `detail`, `telephone`, `complement` en `empilee`), `FreeSlot` (`reservable={false}` sans action, `disposition` `carte` / `colonnes` / `cellule` — grille semaine), `ClosedCell` (« Fermé », grille semaine), `PauseRow`, `NowLine`, `DayStrip`, `SlotPicker`, `SlotConflict`, `AppointmentActions` (sans `onReprogrammer`, pas de bouton « Reprogrammer »), `CancelDialog` ; `DaySummary` : `DayCounters`, `CancelledRow`, `DoctorPresenceRow`, `compterParStatut`
- `components/layout` : `AppShell`, `Sidebar`, `TabBar`, `DashboardHero` (en-tête mobile d'un tableau de bord ; sans `chiffre`, salutation seule ; `hrefProfil` fait des initiales un lien de 44 px vers `/compte` (`ROUTE_COMPTE`), seul accès mobile au compte et à la déconnexion), `FloatingActionLink` (bouton flottant sous 1024 px, avec `ESPACE_ACTION_FLOTTANTE`)
- `components/audit` : `AuditRow` (`disposition` `carte` / `colonnes` / `compacte`, `href` pour une ligne-lien), `AuditDiff` (racine `@container` : avant / après empilés par champ sous 576 px de large (`@xl`), tableau Champ | Avant | Après au-dessus ; rien à régler), `AuditTypeIcon`
- `components/stats` : `Histogram` (colonnes, barre `misEnAvant`), `BarList` (barres horizontales avec complément) ; dessin `aria-hidden` doublé d'un tableau `sr-only`
- `components/brand` : `Logo`, `LogoMark`, `BandeTissee`, `FriseTriangles`, `Zigzag`, `ZigzagCoin`, `TrianglesVides`
- `components/theme` : `ThemeProvider`/`useTheme`, `ThemeSwitcher`
- `components/horloge` : `HorlogeProvider`, `useMaintenant`, `useAujourdhui` ; `components/query` : `QueryProvider` (infrastructure, sans rendu visible)
- `components/icons/Icon.tsx` : `<Icon name="…" />` (liste dans `ICON_NAMES`)

Les pages `/kit` (dont les sections « Palette » et « Typographie », qui présentent les jetons) et `/kit/metier` montrent chaque composant en situation. **Si un besoin n'est pas couvert, me le signaler avant de créer un composant ou un style.** Ne jamais inventer un nouveau style.

**Deux thèmes** : Terracotta (défaut) et Bleu médical, pilotés par `<html data-theme="terracotta|bleu">`. Tout écran doit fonctionner dans les deux, à vérifier avec `ThemeSwitcher`.

**Mobile d'abord** : barre d'onglets en bas sur mobile (`TabBar`), barre latérale à partir de 1024 px (`lg:`). La navigation par rôle vient de `lib/navigation.ts`. Tout élément fixé en bas de l'écran sur mobile (toasts, bouton flottant, marge basse du contenu) se place avec les variables `--tabbar-hauteur`, `--tabbar-marge` (zone sûre comprise) et `--tabbar-encombrement` de `app/globals.css`, jamais avec une valeur en dur.

**Accessibilité** : un statut est toujours signalé par couleur + icône + libellé (`StatusBadge`), cibles tactiles d'au moins 44 px (`Button size="sm"` est le minimum, même si une maquette dessine 40 px), contrastes AA, focus visible (déjà global), respect de `prefers-reduced-motion`. Une icône seule porte un `label`.

**Motif tissé** (`BandeTissee`, `FriseTriangles`, `Zigzag`, `TrianglesVides`) : uniquement en en-têtes, séparateurs et états vides. Jamais en fond plein ni derrière du texte. **Exception** : `ZigzagCoin`, décor d'angle au trait à 35 % d'opacité, réservé à la carte mise en avant (`NextPatientCard disposition="colonnes"`, maquette C-Bureau-Tableau), toujours sous le contenu.

## Conventions de code

- **Textes d'interface en français**, avec apostrophe typographique (`’`) et points de suspension `…`.
- **Dates et heures** : uniquement via `lib/format.ts` (fuseau `Africa/Abidjan`, `formatDateLongue`, `formatDateTitre`, `formatJourCourt`, `formatHeure`, `formatPlage`, `formatRelatif`, `formatAge`, `nomPatient`, `nomMedecin`, `prenomDe`…), accords en nombre `accorder` / `formatCompte` (« 1 absent », « 2 absents »), motif d’inactivité abrégé `motifCourt`. Jamais de `toLocaleString` direct. Calculs sur les jours (ISO `AAAA-MM-JJ`) : `lib/horloge.ts` (`jourIso`, `ajouterJours`, `debutSemaine`, `plageSemaine`, `plageMois`, `numeroSemaine` ISO) ; périodes Jour / Semaine / Mois : `lib/periodes.ts` (`plagePeriode`, `decalerPeriode`) ; agenda (créneaux libres, journée, grille semaine, liens `?date=&vue=&medecin=&rdv=`) : `lib/agenda.ts` ; indicateurs dérivés des statistiques : `lib/statistiques.ts` (`tauxAnnulation`, `evolution`, `OBJECTIF_TAUX_ANNULATION`), libellés `formatPeriode`, `formatPourcentage`, `formatVariation`.
- **Maintenant** : une seule horloge, `lib/horloge.ts`. En mode démo, « maintenant » est figé au lundi 7 décembre 2026, 09h20 (`INSTANT_DEMO`), ou à `DEMO_MAINTENANT` si elle est définie (tests : journée vide, RDV terminé) ; sinon c'est l'heure réelle. Le serveur décide (`lib/server/horloge.ts` : `horlogeFigee`, `maintenantServeur`, `aujourdhuiServeur`) et transmet au navigateur via `HorlogeProvider` (layout `(app)`). Un écran ne fait jamais `new Date()` pour « maintenant » : il utilise `useMaintenant()` / `useAujourdhui()` et passe la valeur à `NextPatientCard`, `formatRelatif`, `formatAge`, `NowLine`.
- **Téléphones** : via `lib/phone.ts`. Stockage en E.164 `+225…` (`toE164`), 10 chiffres, préfixes 01, 05, 07, 21, 25, 27 (`phoneError`, `isValidPhone`), affichage avec `formatLocal`/`formatInternational`. Saisie avec `PhoneInput`.
- **Réseau** : les écrans appellent `lib/services/*`, qui seuls utilisent `lib/api.ts` (`api<T>()`, `ApiError`, `messageErreur()`). Aucun `fetch` dans les composants.
- **Types** : `lib/types.ts`, alignés sur l'API. Listes `as const` + type dérivé (`STATUTS_RDV` → `StatutRdv`), libellés dans des `Record` (`ROLE_LIBELLES`, `MOTIF_ANNULATION_LIBELLES`).
- **Démo** : `lib/demo.ts` n'est importé que par `/kit` et par le magasin de démo du serveur (`lib/server/demo/`). Un écran, un composant, un service ou une requête n'importe jamais `lib/demo.ts` ni `lib/server/*` (règle ESLint `no-restricted-imports` ; les layouts et pages `(app)` gardent `lib/server/session` et `lib/server/horloge`).
- **Classes** : assembler avec `cn()` (`lib/cn.ts`).
- **Imports** : alias `@/` (`@/components/ui/Button`, `@/lib/format`).
- **Nommage** : un fichier PascalCase par famille de composants (`AppointmentCard.tsx` exporte aussi `FreeSlot`, `NowLine`) ; exports nommés, pas d'`export default` sauf pour les fichiers spéciaux de Next (`page`, `layout`…). Composants en anglais, domaine et props en français (`statut`, `rdv`, `creneaux`, `onValueChange`). Valeurs d'énumération sans accents (`Planifie`, `Secretaire`).
- **Client / serveur** : `"use client"` seulement sur les composants interactifs ; les pages restent des composants serveur tant que possible.
- **Champs de saisie** : `forwardRef`, et les libellés, aides et erreurs passent par `Field`.

## Données et état

- **Chaîne d'un appel** : écran → `useQuery(requetes.…)` / `useMutation` (TanStack Query) → `lib/services/*` (une fonction par cas d'usage, typée avec `lib/types.ts`, via `api()`) → route BFF `app/api/...` → API .NET (`relayerVersApi`) ou, en mode démo, magasin `lib/server/demo/`.
- **Mode démo côté serveur** : avec `AUTH_MODE=demo`, les routes `/api/...` lisent et modifient le magasin en mémoire `lib/server/demo/` (`server-only`) : `magasin.ts` (initialisé depuis `lib/demo.ts`, sur `globalThis`, remis à zéro au redémarrage du serveur, contrôle de `version` → 409), `droits.ts` (périmètre du médecin déduit de son compte via `Medecin.utilisateurId`, jamais d'un paramètre ; confrère → 403), `delai.ts` (300 à 600 ms simulés). Sans `AUTH_MODE=demo`, les routes relaient vers l'API (`lib/server/relais-api.ts`, 501 tant qu'il n'est pas branché). Au branchement, seul l'intérieur des routes change ; services et écrans ne bougent pas.
- **Route `/api/...` de données** : `protegerRoute` (rôles) → validation des paramètres (`lirePlage`, `lireJourIso`, 400 en ProblemDetails) → relais ou démo (`delaiDemo`, droits) → `reponseJson` (`Cache-Control: no-store`). Chaque route documente ses règles côté API dans `docs/api/regles-<domaine>.md`.
- **TanStack Query** (`@tanstack/react-query`, version épinglée) : `QueryProvider` dans le layout `(app)`. Clés centralisées dans `lib/query/cles.ts` (jamais de clé composée à la main), requêtes prêtes à l'emploi dans `lib/query/requetes.ts` (`queryOptions`), mutations partagées dans `lib/query/mutations.ts` (`useArrivee`, `useStatutRdv`). Règles d'un RDV (statut Honoré ou Absent, annulation, arrivée, restauration : `refusStatut`, `refusAnnulation`, `refusArrivee`, `refusRestauration`) : `lib/regles-rdv.ts`, seule source pour les routes et l'interface. Valeurs par défaut : `staleTime` 30 s, aucune nouvelle tentative sur 400/401/403/404/409/422/429, au plus 2 sinon, `mutations.retry: false`. Mutations : mise à jour optimiste (`onMutate`), retour en arrière (`onError`), invalidation de la racine du domaine (`cles.<domaine>.tout`). Hors connexion : requêtes en pause, données en cache affichées, `useEnLigne()` (`lib/query/en-ligne.ts`). La déconnexion vide le cache (`queryClient.clear()`). Devtools en développement seulement (devDependency, import dynamique).
- Filtres, date, vue, recherche et pagination : dans les paramètres d'URL (`searchParams`), pas dans un état React.
- Session (utilisateur, rôle) : un Context alimenté par le serveur, sans jamais de jeton. Thème : `ThemeProvider`. Horloge : `HorlogeProvider`.
- État local d'un écran : `useState`, ou `useReducer` pour les parcours en plusieurs étapes.
- Pas de Redux ni de Zustand.

## Contrat avec l'API .NET 10 (à venir)

- JSON en camelCase, énumérations en chaînes (`Planifie`, `Secretaire`…).
- Erreurs au format `ProblemDetails` (type dans `lib/types.ts`).
- **401** : session expirée, retour à la connexion. **403** : accès refusé (`ErrorState`).
- **Mutations d'une ressource versionnée** : la version attendue passe dans l'en-tête `If-Match: "<version>"` (`enTeteVersion` de `lib/api.ts`), jamais dans le corps ; la réponse porte `ETag`. En-tête absent ou invalide → 400 (`lireIfMatch` côté BFF). Convention détaillée dans `docs/api/regles-rendez-vous.md` (§ 6).
- **409** : un créneau pris (`creneauxProposes`, affiché avec `SlotConflict`), une version périmée (`type` `urn:clinirdv:probleme:version-perimee`, `ApiError.versionPerimee`) ou une action impossible dans l'état actuel (`urn:clinirdv:probleme:etat-incompatible`). Types dans `TYPES_PROBLEME` (`lib/types.ts`).
- Comptes jamais supprimés, seulement désactivés. Journal d'audit en ajout seul : aucune modification ni suppression côté interface.

## Sécurité (non négociable)

- Le JWT n'est **jamais** accessible au JavaScript du navigateur. Il est stocké dans des cookies `httpOnly`, `Secure`, `SameSite`, posés par le serveur Next.js.
- Modèle **BFF** : le navigateur appelle uniquement les routes Next.js `/api/...` (route handlers), qui lisent le cookie et transmettent la requête à l'API .NET. L'URL de l'API .NET reste côté serveur (pas de `NEXT_PUBLIC_`).
- Jamais de jeton dans `localStorage`, `sessionStorage`, un état React, un contexte ou une URL.
- Masquer un élément selon le rôle relève de l'ergonomie, pas de la sécurité : les droits sont vérifiés par l'API (403).
- Aucune donnée patient ni aucun jeton dans les logs, la console ou les messages d'erreur.
- **Session** : uniquement dans `lib/server/session.ts` (`server-only`) : `ouvrirSession`, `lireSession`, `fermerSession`, `exigerRole`. Cookie `clinirdv_session` (httpOnly, Secure, SameSite=Lax, 8 h), signé en HMAC-SHA256 avec `SESSION_SECRET`. Au branchement de l'API, seul l'intérieur de ce fichier change. Côté client, `useSession()` (`components/session/SessionProvider.tsx`) ne donne que l'id, le nom et le rôle.
- **Navigateur** : `api()` (`lib/api.ts`) n'appelle que des chemins relatifs `/api/...`, sans jeton ; sur un 401, retour à `/connexion?retour=…`. L'appel à l'API .NET (`API_URL`, `Bearer`) passe par `lib/server/relais-api.ts`, côté serveur uniquement.
- **Pages** : `proxy.ts` ne fait que des vérifications optimistes (cookie lu, redirections vers `/connexion` ou `/acces-refuse` selon `ACCES` de `lib/navigation.ts`) ; `/kit` y passe pour la CSP seulement, sans vérification de session. Les layouts revérifient : `lireSession` dans `app/(app)/layout.tsx`, `exigerRole` pour les sections réservées (`admin/`, `rendez-vous/nouveau/`).
- **Routes `/api/...`** : `proxy.ts` ne couvre pas `/api/*`. Chaque route handler `/api/...` vérifie lui-même la session et le rôle avec `protegerRoute` (`lib/server/http.ts`), qui répond 401/403 en ProblemDetails, sans redirection, et contrôle l'en-tête `Origin` (`origineAutorisee`) pour POST/PUT/PATCH/DELETE. `exigerRole` redirige : il est réservé aux pages et layouts.
- **Redirections** : un paramètre `retour` passe toujours par `cheminRetourSur()` (chemin interne uniquement, pas de redirection ouverte).
- **Mode démo** : les comptes de démonstration ne fonctionnent qu'avec `AUTH_MODE=demo`. Jamais en production (avertissement au démarrage dans `instrumentation.ts`).

## En-têtes de sécurité (non négociable)

- **Où** : `lib/server/securite.ts` (nonce, CSP, listes d'en-têtes), utilisé par `proxy.ts` (CSP à nonce sur chaque page, `Cache-Control: private, no-store` sur les écrans connectés) et par `next.config.ts` (`Referrer-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Permissions-Policy`, HSTS en production, `poweredByHeader: false` ; filet `default-src 'none'` et `no-store` sur `/api/*`). Règles côté API : `docs/api/regles-securite-http.md`.
- **CSP** : `script-src 'self' 'nonce-…' 'strict-dynamic'` (`'unsafe-eval'` en développement seulement) ; en production, `<style>`/`<link>` exigent le nonce (`style-src-elem`), les attributs `style` restent permis (`style-src-attr`) ; `img-src 'self' data: blob:`, `font-src 'self'`, `connect-src 'self'`, `object-src 'none'`, `base-uri`/`form-action 'self'`, `frame-ancestors 'none'`, `upgrade-insecure-requests` en production hors localhost.
- **Toute page passe par le proxy** : ne pas exclure une page HTML du `matcher` de `proxy.ts`, sinon elle n'a ni CSP ni nonce. Le root layout lit le nonce (`headers()`), donc toutes les pages sont dynamiques : c'est voulu.
- **Script inline** : à éviter. Si indispensable, dans un composant serveur, avec `nonce={(await headers()).get("x-nonce") ?? undefined}`, comme `themeInitScript` dans `app/layout.tsx`. Jamais `'unsafe-inline'` dans `script-src`, jamais d'attribut `onclick="…"`, de `javascript:` ni d'`eval`/`new Function`. Un script tiers : avec `next/script` et le nonce, après accord.
- **Style** : pas de `<style>` écrit à la main ni de CSS-in-JS qui injecte des `<style>` (bloqués en production) ; Tailwind et `app/globals.css` suffisent. Les attributs `style={{…}}` (tailles calculées) sont permis.
- **Image, police, appel réseau externes** : interdits. Images dans `public/` ou en `data:`/`blob:`, polices dans `app/fonts/`, appels réseau uniquement vers `/api/...` via `lib/services/*`. Une origine externe = une modification de `construireCsp` après accord.
- **Cache** : pages `(app)` en `private, no-store` ; routes `/api/*` en `no-store` (`reponseJson`, `probleme`). La déconnexion recharge entièrement la page (`window.location.replace`) : ni état React, ni cache du routeur, ni cache TanStack ne survivent, et « Précédent » repasse par le serveur.
- **Vérifier** après tout changement d'en-tête ou de script : `curl -I` sur `/connexion`, `/`, `/kit`, `/api/auth/session`, en `yarn dev` puis `yarn build && yarn start`, et console du navigateur sans violation CSP.

## Méthode de travail

- Un écran à la fois, en suivant le prototype (planches `C-*`, `P-*`, `R-*`, `M-*`, `AD-*`, `G-*`, `J-*`, `BL-*`, `E-Etats`).
- **Toujours proposer un plan avant de coder** : composants du kit réutilisés, besoins non couverts, fichiers touchés.
- Prévoir les états chargement / vide / erreur / hors connexion (`SkeletonList`, `EmptyState`, `ErrorState`, `messageErreur`).
- Avant de déclarer une tâche terminée : `yarn test`, `yarn lint`, `yarn typecheck`, `yarn build`, puis vérification dans les deux thèmes, sur mobile et sur ordinateur.
- **Tests** : toute nouvelle règle métier dans un module pur (`lib/regles-rdv.ts`, `lib/statistiques.ts`, `lib/periodes.ts`, `lib/horloge.ts`, `lib/format.ts`, `lib/phone.ts`, `lib/navigation.ts`…) arrive avec ses tests, cas limites compris (bornes exactes, changement de mois et d’année, priorité entre deux refus). Une règle écrite dans une route `/api/...` se déplace d’abord dans un module pur pour être testée. Tests Vitest sans navigateur ni composant, dans `*.test.ts` à côté du module, imports explicites depuis `vitest` ; fuseau local du processus volontairement éloigné d’Abidjan (`vitest.config.mts`) ; `next/headers` et `next/navigation` simulés par `vi.mock` (voir `lib/server/session.test.ts`) ; `server-only` neutralisé par `tests/server-only.ts`. Les tests d’API par `curl` restent dans `scripts/verif/`.
- Les commits se font directement sur main, un commit par lot (ou par correctif séparé). Ne jamais pousser : c'est moi qui fais le git push.

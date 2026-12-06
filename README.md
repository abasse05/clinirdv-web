# CliniRdv — front Next.js

Application de prise de rendez-vous de la **Clinique Les Palmiers – Cocody**.
Ce dépôt contient le front (Next.js 16 · React 19 · Tailwind CSS v4), branché ensuite sur l'API .NET 10 (JWT, PostgreSQL).

> **État : kit de composants complet (lots 1 et 2).**
> - `/kit` : thèmes et composants de base.
> - `/kit/metier` : composants métier sur des données de démonstration, avec bascule Secrétaire / Médecin / Admin.
>
> Prochaine étape : les écrans de l'application (connexion, tableaux de bord, agenda, patients, prise de RDV, administration, journal), branchés sur l'API.

## Démarrer

```bash
npm install
npm run dev        # http://localhost:3000/kit et /kit/metier
npm run build      # vérification de production
npm run typecheck
```

Node.js 20.9 ou plus récent. Aucune dépendance d'interface externe : composants maison, icônes maison, polices hébergées dans le projet (aucun appel à Google Fonts, utile sur une connexion instable).

## Thèmes

Deux thèmes, **Terracotta** (par défaut) et **Bleu médical**, partagent exactement les mêmes noms de jetons.

- Les valeurs sont dans `app/globals.css`, sous `[data-theme="terracotta"]` et `[data-theme="bleu"]`.
- Le bloc `@theme inline` les transforme en utilitaires Tailwind : `bg-action`, `text-encre`, `border-filet`, `bg-structure`, `bg-planifie-bg`, `text-honore-fg`…
- **Règle d'équipe : aucun code couleur en dur dans les composants.** Une nouvelle couleur = un nouveau jeton dans les deux thèmes.

| Jeton | Usage | Terracotta | Bleu médical |
|---|---|---|---|
| `fond` | fond de page | `#FFFFFF` | `#FFFFFF` |
| `surface` | cartes, champs | `#FFFBF5` | `#F8FAFD` |
| `filet` | bordures | `#EADCC9` | `#DDE6F0` |
| `encre` / `texte-2` | textes | `#2A1D16` / `#735E50` | `#13233A` / `#56677D` |
| `structure` | barre latérale, en-têtes | `#1F4D3A` | `#0F3B66` |
| `action` | boutons, liens | `#B4532F` | `#1E6FB8` |
| `accent` / `accent-pale` | motif, « prochain patient » | `#D99A35` / `#F5E3C2` | `#2BA59E` / `#DCEBF8` |
| `danger` | annulation, erreurs | `#8E3B1E` | `#A23B25` |

Statuts (fond / texte) : `planifie-*`, `honore-*`, `annule-*`, `absent-*`. Honoré reste vert, Annulé reste rouge dans les deux thèmes.

### Changer de thème

```tsx
import { useTheme } from "@/components/theme/ThemeProvider";
const { theme, setTheme } = useTheme(); // "terracotta" | "bleu"
```

`<ThemeSwitcher />` fournit le sélecteur accessible. Le choix est mémorisé dans le navigateur, et un petit script dans `<head>` l'applique avant l'affichage (pas de « flash »).
Pour l'enregistrer dans le compte : passer `initialTheme` (préférence renvoyée par l'API à la connexion) et `onThemeChange` (appel `PATCH /api/me/preferences`) à `<ThemeProvider>` dans `app/layout.tsx`.

## Composants du lot 1

| Fichier | Contenu |
|---|---|
| `components/brand/Logo.tsx` | `Logo`, `LogoMark` — stéthoscope, suit le thème |
| `components/brand/Motif.tsx` | `BandeTissee`, `Zigzag`, `TrianglesVides` (en-têtes, séparateurs, états vides uniquement) |
| `components/icons/Icon.tsx` | `<Icon name="calendar" />` — 29 icônes maison au trait |
| `components/ui/Button.tsx` | variantes `principal`, `structure`, `secondaire`, `danger`, `danger-contour`, `fantome` ; `loading` |
| `components/ui/Field.tsx` | `Field` : libellé, aide, erreur reliés au champ (`aria-describedby`, `aria-invalid`) |
| `components/ui/Input.tsx` | `Input`, `PasswordInput` (Afficher / Masquer), `SearchInput`, `Textarea`, `Select` |
| `components/ui/PhoneInput.tsx` | indicatif **+225** fixe, 10 chiffres affichés par paires ; validation dans `lib/phone.ts` |
| `components/ui/Switch.tsx` | interrupteur avec libellé et description |
| `components/ui/RadioCards.tsx` | choix unique en grandes cartes (patient, médecin, rôle) |
| `components/ui/StatusBadge.tsx` | Planifié / Honoré / Annulé / Absent : couleur + icône + libellé |
| `components/ui/States.tsx` | `EmptyState`, `ErrorState`, `Skeleton`, `SkeletonList` |
| `components/ui/Toast.tsx` | `useToast().show(...)` : succès 6 s avec « Annuler », erreur persistante |

### Exemple

```tsx
<Field label="Téléphone" error={phoneError(tel) ?? undefined}>
  <PhoneInput value={tel} onValueChange={setTel} />
</Field>
<StatusBadge statut="Honore" />
<Button loading={envoi} loadingLabel="Enregistrement…">Confirmer le rendez-vous</Button>
```

## Composants du lot 2 (métier)

| Fichier | Contenu |
|---|---|
| `components/layout/AppShell.tsx` | `AppShell`, `Sidebar`, `TabBar` — navigation selon le rôle (`lib/navigation.ts`), barre latérale ≥ 1024 px, onglets flottants en dessous |
| `components/rdv/AppointmentCard.tsx` | `AppointmentCard` (listes), `AppointmentCell` (grille semaine), `NextPatientCard`, `FreeSlot`, `NowLine` |
| `components/rdv/DayStrip.tsx` | barre de jours (flèches du clavier, nombre de RDV) |
| `components/rdv/SlotPicker.tsx` | `SlotPicker` (libres / pris barrés / choisi, matin et après-midi), `SlotConflict` (réponse 409 et alternatives) |
| `components/rdv/AppointmentActions.tsx` | Marquer honoré, Absent, Reprogrammer, Annuler ; `CancelDialog` avec motif obligatoire |
| `components/audit/AuditDiff.tsx` | `AuditRow`, `AuditDiff` (tableau Champ / Avant / Après, champs inchangés repliables), `AuditTypeIcon` |
| `components/ui/Dialog.tsx` | fenêtre modale sur `<dialog>` natif : remonte du bas sur mobile, centrée sur ordinateur |
| `components/ui/Segmented.tsx` | `Segmented` (Jour / Semaine…), `Chip` (filtres) |
| `components/ui/Stepper.tsx` | étapes du parcours guidé (barre sur mobile, liste sur ordinateur) |
| `components/ui/Avatar.tsx` | initiales, couleur stable par personne |

Bibliothèques :

- `lib/types.ts` — types alignés sur l'API (`Patient`, `Medecin`, `RendezVous`, `Creneau`, `Utilisateur`, `Session`, `AuditEntry`, `ProblemDetails`, `PageResult`…).
- `lib/format.ts` — dates et heures en français, fuseau `Africa/Abidjan` : « lundi 7 décembre 2026 », « 09h30 », âge, « dans 10 min ».
- `lib/api.ts` — client `fetch` avec jeton JWT, erreurs `ApiError` (401 session expirée, 403 accès refusé, 409 conflit, hors connexion) et `messageErreur()` en français.
- `lib/navigation.ts` — menus par rôle (barre latérale et onglets).
- `lib/demo.ts` — données de démonstration (à ne pas importer en production).

## Côté API .NET

- JSON en camelCase, énumérations en chaînes (`JsonStringEnumConverter`) : `StatutRdv` = `Planifie | Honore | Annule | Absent`, `Role` = `Secretaire | Medecin | Admin`.
- Erreurs au format `ProblemDetails`. Pour un créneau pris entre-temps : **409** avec `creneauxProposes`.
- `RendezVous.version` : jeton de concurrence (`xmin` PostgreSQL) renvoyé lors des mises à jour, pour détecter deux modifications simultanées.
- Toujours appliquer les droits côté serveur : un médecin ne lit que ses patients et RDV (403 sinon). La navigation par rôle du front n'est qu'un confort.
- `lib/phone.ts` : `toE164()` envoie `+2250708123456` ; appliquer la même règle de validation côté serveur (10 chiffres, préfixes 01, 05, 07, 21, 25, 27).

## Accessibilité

Cibles tactiles de 44 px minimum, focus visible, contrastes AA, statuts jamais signalés par la seule couleur, animations réduites si `prefers-reduced-motion`.

## Licences

Polices sous SIL Open Font License 1.1 — voir `app/fonts/LICENCES.md`.

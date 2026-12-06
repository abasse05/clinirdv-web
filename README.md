# CliniRdv — front Next.js

Application de prise de rendez-vous de la **Clinique Les Palmiers – Cocody**.
Ce dépôt contient le front (Next.js 16 · React 19 · Tailwind CSS v4), branché ensuite sur l'API .NET 10 (JWT, PostgreSQL).

> **État : lot 1 du kit de composants.** Thèmes, composants de base et page de démonstration `/kit`.
> Le lot 2 ajoutera les composants métier (carte RDV, créneaux, barre latérale par rôle, assistant de prise de RDV, journal avant/après) et les types de l'API.

## Démarrer

```bash
npm install
npm run dev        # http://localhost:3000/kit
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

## Côté API .NET

- `lib/types.ts` : `StatutRdv` (`Planifie`, `Honore`, `Annule`, `Absent`) et `Role` (`Secretaire`, `Medecin`, `Admin`) — sérialiser les énumérations C# en chaînes (`JsonStringEnumConverter`).
- `lib/phone.ts` : `toE164()` envoie `+2250708123456` ; appliquer la même règle de validation côté serveur (10 chiffres, préfixes 01, 05, 07, 21, 25, 27).

## Accessibilité

Cibles tactiles de 44 px minimum, focus visible, contrastes AA, statuts jamais signalés par la seule couleur, animations réduites si `prefers-reduced-motion`.

## Licences

Polices sous SIL Open Font License 1.1 — voir `app/fonts/LICENCES.md`.

# Médecins — règles pour l’API .NET

Cahier des charges de la lecture des fiches médecins, tiré des tableaux de bord (étape 4). La gestion (création, horaires, désactivation) viendra avec les écrans G-*.

## Contexte

- Route BFF : `GET /api/medecins`, protégée par `protegerRoute`, relayée vers l’API (`lib/server/relais-api.ts`), ou servie par le magasin de démo si `AUTH_MODE=demo`.
- JSON en camelCase, erreurs en `ProblemDetails`.

## Règles

### 1. Liste

`GET /medecins`

- **200** : `Medecin[]` (voir `lib/types.ts`) : identité, `specialite`, `actif`, `motifInactivite`, `dureeCreneau`, `horaires` (jour 1 = lundi … 6 = samedi, `debut`/`fin` en `HH:mm`, heure d’Abidjan).
- Médecins **actifs et inactifs** : le tableau de bord Admin affiche « 5 / 6 » et le motif du médecin inactif (« Dr Ehui Clarisse en congé »).
- Tri : par nom, puis par prénoms (ordre français).

### 2. Droits par rôle

- **Secrétaire, Admin** : tous les médecins.
- **Médecin** : **sa seule fiche**, déduite du jeton (compte rattaché via `utilisateurId`). Il en a besoin pour ses horaires, ses créneaux libres et sa pause. Compte médecin non rattaché → **403**.
- Sans jeton valide → **401**.

### 3. Données exposées

- `utilisateurId` ne sert qu’au rattachement. L’API peut l’omettre pour la Secrétaire. Aucune donnée du compte (e-mail, dernière connexion) dans cette ressource.
- Un médecin désactivé n’est jamais supprimé : il reste lisible, avec `actif: false`.

## Côté front

- Service : `listerMedecins()` (`lib/services/medecins.ts`), requête `requetes.medecins()`, mise en cache 5 minutes (`staleTime`).

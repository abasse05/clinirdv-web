# Statistiques d’activité — règles pour l’API .NET

Cahier des charges des indicateurs de la vue d’ensemble Admin (maquettes AD-Bureau, M-Mobile 05, BL-Admin ; étape 4d).

## Contexte

- Route BFF : `GET /api/statistiques/activite`, protégée par `protegerRoute` (rôle Admin), relayée vers l’API, ou calculée par le magasin de démo si `AUTH_MODE=demo` (`lib/server/demo/statistiques.ts`).
- Les agrégats sont calculés **par l’API**, en base : le navigateur ne télécharge pas tous les RDV d’une période pour compter.
- Le front ne calcule que des indicateurs dérivés de la réponse (taux, évolution, regroupement par semaine), dans `lib/statistiques.ts`, module pur.
- Tous les jours sont des dates ISO `AAAA-MM-JJ`, en heure d’Abidjan (UTC+0), bornes incluses. Un RDV appartient au jour de son **début**.

## 1. Requête

`GET /statistiques/activite` accepte deux formes, **jamais mêlées** :

| Forme | Paramètres | Plage couverte |
|---|---|---|
| **Période** (utilisée par l’écran) | `periode=jour\|semaine\|mois&date=AAAA-MM-JJ` | La période qui contient `date` : le jour lui-même ; la semaine du lundi au samedi (la clinique est fermée le dimanche) ; le mois civil, du 1er au dernier jour. |
| Plage libre | `du=AAAA-MM-JJ&au=AAAA-MM-JJ` | `du` à `au`, 31 jours au plus. |

- La plage d’une période est calculée par `plagePeriode` (`lib/periodes.ts`), partagée par la route et l’écran.
- La BFF relaie la forme reçue telle quelle : `?periode=…&date=…` ou `?du=…&au=…`.
- Un jour de fermeture (dimanche) en vue Jour donne **200** avec des zéros. Ce n’est pas une erreur.

### Validation (400, ProblemDetails)

- `periode` différente de `jour`, `semaine`, `mois` ;
- `date` absente ou invalide avec `periode` (ex. `2026-02-30`), ou `date` sans `periode` ;
- `periode`/`date` mêlées à `du`/`au` ;
- forme plage libre : `du` ou `au` absents ou invalides, `du > au`, plus de 31 jours ;
- aucun paramètre.

### Droits

- **Admin** uniquement. Secrétaire et Médecin → **403**, contrôlé **avant** la validation des paramètres. Sans jeton → **401**.
- Aucune donnée nominative de patient dans la réponse : seulement des nombres et des fiches médecins résumées.

## 2. Réponse 200 : `StatistiquesActivite` (`lib/types.ts`)

| Champ | Contenu |
|---|---|
| `du`, `au` | Plage couverte, bornes incluses. |
| `total` | RDV dont le début tombe dans la plage, **tous statuts**. |
| `parStatut` | `Planifie` / `Honore` / `Annule` / `Absent`, les 4 clés toujours présentes. Leur somme vaut `total`. |
| `aRenseigner` | RDV encore `Planifie` dont le **début est passé** (« maintenant » du serveur) : statut à renseigner. |
| `periodePrecedente` | `{ du, au, total }` de la période de comparaison (§ 3.2). |
| `parJour` | Un élément par jour d’ouverture, **dimanches exclus**, jours à 0 compris. Tous statuts. Somme = `total`. |
| `parHeure` | Seulement si la plage fait **un jour** (`du = au`), sinon `null`. Tranches d’une heure (`"08:00"` = de 08h00 à 08h59) selon l’heure de début, de **08h à 16h** (le dernier créneau commence avant 17h), élargies si un RDV tombe en dehors. Tranches à 0 comprises. Tous statuts. Somme = `total`. |
| `parMedecin` | `{ medecin, total, annules }` : médecins actifs, et médecins inactifs ayant eu des RDV dans la plage. Tri : `total` décroissant, puis nom. `total` tous statuts, `annules` compris dans `total`. |
| `medecins` | `{ actifs, total, inactifs: [{ medecin, motif }] }` (§ 3.5). |
| `nouveauxPatients` | Dossiers patients dont la date de création (`creeLe`) tombe dans la plage. |

## 3. Définitions des indicateurs

### 3.1 RDV de la période et répartition

- **RDV de la période** = `total`, tous statuts confondus (annulés et absents compris). C’est le volume d’activité planifiée.
- **Répartition** affichée : « dont 3 honorés, 9 annulés, 2 absents, 55 à venir ».
  - « **à venir** » = `parStatut.Planifie − aRenseigner` (Planifiés dont le début n’est pas passé) ;
  - « **à renseigner** » = `aRenseigner`, affiché seulement s’il est supérieur à 0 : un Planifié passé n’est pas « à venir », il attend son statut (honoré ou absent) ;
  - accord en nombre : « 1 absent », « 2 absents ».

### 3.2 Évolution par rapport à la période précédente

- **Formule** : `total / periodePrecedente.total − 1`, **arrondie à l’entier** (0,5 arrondi en s’éloignant de zéro). Le signe est toujours affiché, avec un vrai signe moins : « +13 % », « −5 % ». Un arrondi à 0 s’affiche « stable ».
- **Période de comparaison** (choisie par l’API) :
  - **Jour** → le même jour de la semaine précédente (J−7). Comparer un samedi, ouvert le matin seulement, à un vendredi n’aurait pas de sens ;
  - **Semaine** → la semaine précédente, du lundi au samedi ;
  - **Mois** → le mois civil précédent entier ;
  - plage libre : un mois civil complet est comparé au mois civil précédent ; sinon, la même plage est décalée d’un nombre entier de semaines (arrondi supérieur), pour comparer les mêmes jours ouvrés.
- **Période précédente vide** (`periodePrecedente.total = 0`) : pas de pourcentage. L’écran affiche « aucun RDV semaine 49 » (ou « … le lundi 30 novembre », « … en octobre »).
- **Mois non terminé** : **aucun pourcentage**. L’écran affiche « **Mois en cours** », sur ordinateur comme sur mobile. La variation d’un mois ne s’affiche que si ce mois est **entièrement passé** (`au` < aujourd’hui) ; un mois qui n’a pas commencé affiche « Mois à venir ».
  - **Raison** : un mois en cours ne compte que les RDV déjà pris, alors que le mois précédent est complet. Sur la démo, décembre (réservé jusqu’au 19, aucun RDV après) compte 154 RDV contre 222 en novembre : le « −31 % » obtenu ne mesurerait pas une baisse d’activité, seulement un mois pas encore rempli.
  - Jour et Semaine gardent l’évolution pour la période en cours (maquette AD-Bureau : « +9 % vs semaine 49 » le lundi de la semaine 50). Leur écart de remplissage est faible et connu des équipes.
- **Où** : `evolution(stats, periode, aujourdhui)` dans `lib/statistiques.ts`, qui renvoie `variation`, `aucun-precedent`, `mois-en-cours` ou `mois-a-venir`. L’API n’a rien à faire de plus : elle renvoie toujours `periodePrecedente`.

### 3.3 Taux d’annulation

- **Formule** : `parStatut.Annule / total`. Les absents et les RDV à venir sont au **dénominateur**, pas au numérateur : une absence n’est pas une annulation, elle est suivie à part. Contrôle sur la maquette : 6 / 68 = 8,8 %.
- **Arrondi** : 1 décimale, virgule : « 13,0 % ». Période sans RDV : « — ».
- **Objectif** : `OBJECTIF_TAUX_ANNULATION = 0.1` (`lib/statistiques.ts`), constante de configuration, affichée « Objectif : sous 10 % ». À partir de 10 % inclus, l’objectif est dépassé : « Objectif : sous 10 % · dépassé ».

### 3.4 Nouveaux patients

- Dossiers dont `creeLe` (heure d’Abidjan) tombe dans la plage.
- Libellé : « aujourd’hui », « cette semaine », « ce mois-ci » pour la période en cours ; sinon la période (« le 30 novembre », « semaine 49 », « en novembre »).

### 3.5 Médecins actifs

- `medecins.actifs / medecins.total` : fiches médecins actives (`Medecin.actif`) **au moment de la requête**, sur le total des fiches.
- **Limite** : l’historique des activations n’est pas conservé. Le chiffre ne dépend donc **pas de la période** consultée : la semaine 45 affiche les médecins actifs aujourd’hui. Un calcul par période demanderait un historique (dates d’activation, de congé) côté API.
- Libellé, à partir de `medecins.inactifs` :
  - aucun inactif → « Tous en activité » ;
  - un inactif → nom et motif abrégé : « Dr Ehui Clarisse en congé » (« Dr Ehui en congé » sur mobile) ; sans motif, « Dr Ehui Clarisse inactif » (« Dr Ehui inactif ») ;
  - plusieurs → « Dr Ehui Clarisse et 1 autre » (« Dr Ehui et 1 autre » sur mobile).
- Motif abrégé (`motifCourt`, `lib/format.ts`) : première lettre en minuscule, coupé avant « jusqu’ » (« En congé jusqu’au lundi 14 décembre » → « en congé ») ; un motif sans « jusqu’ » reste entier, tronqué à l’écran s’il dépasse la ligne. Les lecteurs d’écran lisent le nom complet et le motif entier : « Dr Ehui Clarisse, en congé jusqu’au lundi 14 décembre ».

### 3.6 RDV par jour, par heure, par semaine

- **Semaine** → `parJour` (6 barres). La barre d’aujourd’hui est mise en avant si elle est dans la période.
- **Jour** → `parHeure` (9 barres de 08h à 16h, la pause de midi apparaît à 0). La tranche de l’heure en cours est mise en avant si le jour est aujourd’hui.
- **Mois** → `parJour` regroupé par semaine ISO, coupée aux bornes du mois (`regrouperParSemaine`, `lib/statistiques.ts`) : 4 à 6 barres, « S49 » = du 1er au 5 décembre. La semaine en cours est mise en avant.
- Tous statuts, **annulés compris** : la somme des barres vaut `total` (maquette : 14 + 13 + 12 + 11 + 13 + 5 = 68).

### 3.7 Activité par médecin

- `parMedecin` : une barre par médecin, longueur = `total / max(total)`, avec « N annul. » à côté.
- `total` tous statuts, annulés compris (maquette : 22 + 16 + 14 + 11 + 5 = 68, annulations 2 + 2 + 1 + 1 + 0 = 6).

## 4. Exemples chiffrés (données de démo)

« Maintenant » = lundi 7 décembre 2026, 09h20 (`INSTANT_DEMO`). Données de démo : semaines 45 à 51 (2 novembre au 19 décembre), plus un RDV d’août (historique de Koffi Ange).

### Semaine 50 — `?periode=semaine&date=2026-12-07`

| Indicateur | Valeur |
|---|---|
| Plage | 2026-12-07 → 2026-12-12 |
| RDV de la semaine | **69**, dont 3 honorés, 9 annulés, 2 absents, 55 à venir (`aRenseigner` = 0) |
| Évolution | 69 contre 61 (semaine 49, du 30 novembre au 5 décembre) → **+13 % vs semaine 49** |
| Taux d’annulation | 9 / 69 = **13,0 %** (objectif dépassé) |
| Médecins actifs | **5 / 6**, Dr Ehui Clarisse · en congé jusqu’au lundi 14 décembre |
| Nouveaux patients | **3** (créés le 7 décembre) |
| RDV par jour | lun. 19, mar. 15, mer. 10, jeu. 16, ven. 6, sam. 3 |
| Activité par médecin | N’Guessan 26 (3 annul.), Koné 17 (2), Yao 11 (1), Bamba 9 (3), Kambiré 6 (0) |

### Jour — `?periode=jour&date=2026-12-07`

| Indicateur | Valeur |
|---|---|
| RDV du jour | **19**, dont 3 honorés, 3 annulés, 2 absents, 11 à venir |
| Évolution | 19 contre 13 (lundi 30 novembre) → **+46 %** |
| Taux d’annulation | 3 / 19 = **15,8 %** |
| Nouveaux patients | **3** |
| RDV par heure | 08h 3, 09h 4, 10h 3, 11h 2, 12h 0, 13h 0, 14h 3, 15h 2, 16h 2 |

Un dimanche (`date=2026-12-13`) : 200, `total` 0, `parJour` vide, `parHeure` de 9 tranches à 0.

### Mois de décembre (en cours) — `?periode=mois&date=2026-12-07`

| Indicateur | Valeur |
|---|---|
| Plage | 2026-12-01 → 2026-12-31 ; comparaison : 2026-11-01 → 2026-11-30 |
| RDV du mois | **154**, dont 38 honorés, 22 annulés, 6 absents, 88 à venir |
| Évolution | **« Mois en cours »**, aucun pourcentage (§ 3.2). Pour information, `periodePrecedente.total` = 222. |
| Taux d’annulation | 22 / 154 = **14,3 %** |
| Nouveaux patients | **7** |
| RDV par semaine | S49 48, S50 69, S51 37, S52 0, S53 0 |

### Mois de novembre (passé) — `?periode=mois&date=2026-11-15`

| Indicateur | Valeur |
|---|---|
| RDV du mois | **222**, dont 180 honorés, 27 annulés, 15 absents, 0 à venir |
| Évolution | octobre ne compte aucun RDV → « aucun RDV en octobre », pas de pourcentage |
| Taux d’annulation | 27 / 222 = **12,2 %** |
| Nouveaux patients | **0** |
| Activité par médecin | N’Guessan 71 (8 annul.), Bamba 50 (9), Koné 43 (2), Yao 34 (4), Kambiré 24 (4) |

## 5. Côté front

- Service : `statistiquesActivite({ periode, date })` (`lib/services/statistiques.ts`) ; requête `requetes.activite({ periode, date })` ; clé `cles.statistiques.activite({ periode, date })`.
- Période et date viennent de l’URL de l’écran (`/?periode=semaine&date=2026-12-07`) ; par défaut, la semaine qui contient aujourd’hui (`useAujourdhui()`).
- Indicateurs dérivés : `lib/statistiques.ts` (`tauxAnnulation`, `objectifDepasse`, `evolution`, `regrouperParSemaine`, `OBJECTIF_TAUX_ANNULATION`) ; périodes : `lib/periodes.ts` (`plagePeriode`, `decalerPeriode`, `lirePeriode`) ; libellés : `lib/format.ts` (`formatPeriode`, `formatPeriodeComparaison`, `formatPourcentage`, `formatVariation`) ; semaine ISO : `numeroSemaine` (`lib/horloge.ts`).

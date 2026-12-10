# Finitions à reprendre

Écarts mineurs avec les maquettes, acceptés pour l'instant et à reprendre plus tard.
Chaque entrée indique l'écran, la planche concernée (`docs/maquettes/prototype/`), l'écart et la piste de correction.
Une entrée réglée est retirée de la liste dans le commit qui la corrige.

## Agenda (`/agenda`)

| Écran | Planche | Écart | Piste |
|---|---|---|---|
| Agenda, ordinateur, vue semaine | C-Bureau-Agenda, BL-Agenda | Le titre est « Semaine du 7 au 12 décembre » en `text-titre-page` (42 px). La maquette affiche « 7 – 12 décembre 2026 » en 34 px. | Ajouter dans `lib/format.ts` un format de plage court avec l'année (« 7 – 12 décembre 2026 », avec les changements de mois et d'année), testé, puis l'utiliser dans le titre. Garder le jeton `titre-page`, ou proposer un jeton si les 34 px reviennent sur d'autres planches (règle des 2 px). |
| Agenda, ordinateur, vue semaine | C-Bureau-Agenda | Pas de ligne « Maintenant » dans la grille : elle n'apparaît que dans la vue jour. | Ajouter une ligne fine entre les deux lignes horaires qui encadrent l'heure actuelle, limitée à la colonne du jour (ou un repère dans l'en-tête du jour). Le calcul se fait dans `construireSemaineAgenda` (`lib/agenda.ts`), avec des tests. |
| Agenda, détail d'un RDV (panneau ordinateur et détail mobile) | C-Bureau-Agenda, BL-Agenda | Le bloc « Reprogrammer — prochains créneaux libres » et son bouton n'existent pas : la prise de RDV n'est pas encore faite. | À brancher avec l'écran Nouveau rendez-vous (R-Mobile, R-Bureau). Prochains créneaux libres du même médecin, puis `onReprogrammer` d'`AppointmentActions`. Le médecin reste sans « Reprogrammer ». |

## Patients (`/patients`, `/patients/nouveau`, `/patients/modifier`)

| Écran | Planche | Écart | Piste |
|---|---|---|---|
| Liste, ordinateur | P-Bureau, BL-Patients | Les puces de filtre « Tous », « RDV à venir », « Vus ce mois-ci » et « Sans téléphone » sont absentes. « Sans téléphone » contredit le téléphone obligatoire. | Décider des filtres utiles (sans « Sans téléphone »), puis ajouter `?filtre=` à `GET /api/patients` (règle dans `lib/patients.ts`, avec tests) et des `Chip` dans l'en-tête. |
| Liste, mobile | P-Mobile 01 | La partie du nom qui correspond à la recherche n'est pas surlignée (`<mark>`). | Fonction pure de découpage (nom normalisé, début de mot) dans `lib/patients.ts`, avec tests ; style du surlignage à valider (jeton `accent-pale`). |
| Liste, ordinateur | P-Bureau | 20 lignes par page au lieu de 10. Sous 768 px de liste (fiche ouverte, écran de 1280 px), « Sexe · âge » passe sous le nom au lieu d'avoir sa colonne. | Taille de page à confirmer. La colonne revient dès que la liste est assez large (container query `@3xl`). |
| Fiche, en-tête (mobile et panneau) | P-Mobile 03, P-Bureau | « Modifier » est un bouton `secondaire` (crème). La maquette le dessine en voile clair sur fond structure. | Ajouter au kit une variante de bouton sur fond `structure` (`bg-voile`, texte `sur-structure`), après accord. |
| Fiche, ordinateur | P-Bureau | « Prochains rendez-vous » est un titre suivi d'une carte par RDV. La maquette met le libellé en majuscules dans la carte, sans badge. Le nom est en 28 px (maquette : 26 px, règle des 2 px). | Garder la liste (plusieurs RDV à venir possibles), ou passer au libellé en majuscules si un seul RDV. |
| Formulaire | P-Mobile 04, PF-Bureau | Le sexe se choisit avec des `RadioCards` (58 px). La maquette dessine un segmenté de 42 px, et `Segmented` (boutons `aria-pressed`, 40 px) n'est pas un groupe radio. Le message d'erreur sous le sexe reprend les classes de `Field`, qui ne couvre pas un groupe de choix. | Ajouter au kit un segmenté en vrais boutons radio de 44 px, avec une prop `error`, ou une prop `error` sur `RadioCards`. |
| Formulaire, ordinateur | PF-Bureau, BL-FormPatient | Le champ « Second téléphone (facultatif) » n'existe pas : il est hors du périmètre demandé, et sa maquette est fautive (erreur « 1 » sur un champ vide). | Si le besoin est confirmé : ajouter un champ à `Patient` et à l'API, avec la même validation que le téléphone, mais facultatif. |
| Formulaire, ordinateur | PF-Bureau | « Modifications en cours » montre le numéro saisi sous la forme « +225 07 08 12 34 5 », sans « … » final. | Sans conséquence ; à ajuster si la maquette est confirmée. |
| Doublon possible, conflit de version | — (aucune planche) | Ces états n'ont pas de maquette. Le doublon est un `Notice` info avec une icône d'alerte, le conflit un `Notice` erreur, tous deux au-dessus des champs. | À valider en revue, ou à dessiner (planche E-Etats). |

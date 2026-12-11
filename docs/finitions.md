# Finitions à reprendre

Écarts mineurs avec les maquettes, acceptés pour l'instant et à reprendre plus tard.
Chaque entrée indique l'écran, la planche concernée (`docs/maquettes/prototype/`), l'écart et la piste de correction.
Une entrée réglée est retirée de la liste dans le commit qui la corrige.

## Agenda (`/agenda`)

| Écran | Planche | Écart | Piste |
|---|---|---|---|
| Agenda, ordinateur, vue semaine | C-Bureau-Agenda, BL-Agenda | Le titre est « Semaine du 7 au 12 décembre » en `text-titre-page` (42 px). La maquette affiche « 7 – 12 décembre 2026 » en 34 px. | Ajouter dans `lib/format.ts` un format de plage court avec l'année (« 7 – 12 décembre 2026 », avec les changements de mois et d'année), testé, puis l'utiliser dans le titre. Garder le jeton `titre-page`, ou proposer un jeton si les 34 px reviennent sur d'autres planches (règle des 2 px). |
| Agenda, ordinateur, vue semaine | C-Bureau-Agenda | Pas de ligne « Maintenant » dans la grille : elle n'apparaît que dans la vue jour. | Ajouter une ligne fine entre les deux lignes horaires qui encadrent l'heure actuelle, limitée à la colonne du jour (ou un repère dans l'en-tête du jour). Le calcul se fait dans `construireSemaineAgenda` (`lib/agenda.ts`), avec des tests. |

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

## Prise de RDV (`/rendez-vous/nouveau`)

| Écran | Planche | Écart | Piste |
|---|---|---|---|
| Étape « Date et créneau », ordinateur | R-Bureau, BL-PriseRdv | La grille de la semaine (six colonnes de créneaux, pause, « N libres » par jour) est remplacée par `DayStrip` + `SlotPicker`, comme sur mobile. Les jours n'affichent pas leur nombre de créneaux libres. | Composant de grille de choix (créneaux réservables d'une semaine) à proposer au kit, après accord ; le calcul existe déjà (`creneauxDuJour`, `lib/regles-creneau.ts`). |
| Après la confirmation | R-Mobile 07 | Pas d'écran de confirmation : un toast de succès, puis retour à la page d'origine (agenda, fiche patient ou tableau de bord). | Garder le toast (parcours plus court), ou ajouter un écran final si la maquette est confirmée. |
| Toast de succès, mobile | R-Mobile, E-Etats | À 375 px, avec l'action « Voir dans l'agenda », le message tient dans une colonne étroite (le `Toast` du kit garde l'action sur la même ligne). | Dans `Toast` (kit), faire passer l'action sous le message quand la place manque, après accord. |
| En-tête mobile | R-Mobile | « Étape x sur 5 » est affiché dans le `Stepper` mobile, sous « Retour / Annuler », et non au centre de l'en-tête. | Sans conséquence ; à déplacer si la maquette est confirmée. |
| Étape « Motif » | R-Mobile 04, R-Bureau | Le motif est un champ libre (120 caractères, compteur) complété par des puces de suggestion. La maquette ne montre que des puces. | Garder le champ libre (motifs variés), ou limiter aux puces si la liste de motifs est arrêtée. |
| Créneau pris (409) | R-Mobile 06 | Trois créneaux proposés au lieu de quatre (`NOMBRE_CRENEAUX_PROPOSES`, aligné sur le contrat de l'API). | Passer à 4 dans `lib/regles-creneau.ts` et dans la règle de l'API si souhaité. |
| Étape « Date et créneau » | R-Mobile 03, R-Bureau | Les autres RDV du patient (chez d'autres médecins) ne sont pas marqués dans le `SlotPicker` : un chevauchement n'est signalé qu'à la confirmation (409 `patient-indisponible`). | Charger les RDV du patient sur la semaine et désactiver les créneaux qui chevauchent, avec un libellé. |
| Rappel par SMS | R-Mobile 04, R-Bureau | Le libellé ne promet pas d'envoi (« Demande enregistrée avec le rendez-vous ») : aucun SMS n'est envoyé tant que le service n'existe pas. | Reprendre le texte de la maquette quand l'envoi sera branché côté API. |
| Agenda, panneau d'un RDV, ordinateur | C-Bureau-Agenda, BL-Agenda | Le bloc « Reprogrammer — prochains créneaux libres » est placé après les actions, et non entre « Absent » et « Annuler ». | Ajouter à `AppointmentActions` (kit) un emplacement entre les boutons, après accord. |
| Journal d'audit, conflit de créneau | — | Le libellé commence par une minuscule (« mar. 8 déc. 10h00 déjà pris · Dr … »). | Passer par un format de date à majuscule initiale dans `lib/format.ts`. |
| Consultation sans RDV | — (aucune planche) | Patient sans rendez-vous sur le créneau en cours : à définir ; aujourd'hui refusé par `creneau-passe`. | Décider du parcours (RDV créé à l'instant, arrivée immédiate) et de sa règle dans `lib/regles-creneau.ts`. |
| Rappel par SMS | R-Mobile 04, R-Bureau | Le rappel est désactivé par défaut : la secrétaire l'active explicitement pour chaque RDV. | Consentement SMS du patient dans sa fiche ; activer le rappel par défaut seulement pour les patients qui ont consenti. |

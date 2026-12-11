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

## Administration (`/admin/medecins`, `/admin/comptes`, `/nouveau-mot-de-passe`)

| Écran | Planche | Écart | Piste |
|---|---|---|---|
| Bascule Médecins \| Comptes, mobile | G-Mobile 01, 03 | La bascule change de page : ce sont deux liens (`aria-current`) habillés comme `Segmented`, dans `admin/_gestion/communs.tsx`. `Segmented` du kit est fait de boutons `aria-pressed`, sans lien. | Ajouter au kit une variante de `Segmented` en liens, après accord. |
| Fiche médecin, ordinateur | G-Bureau-Medecins, BL-GMedecins | Le panneau est le formulaire complet : statut, nom, prénoms, spécialité, durée de créneau, horaires. La maquette n’y montre que l’interrupteur, la spécialité et la grille, avec « Annuler » et « Enregistrer les horaires ». Le bouton est « Enregistrer la fiche », sans « Annuler » (la croix ferme le panneau). | Garder une seule fiche modifiable (création et modification sur le même formulaire), ou séparer « Modifier l’identité » si la maquette est confirmée. |
| Fiche médecin, mobile | G-Mobile 02 | « Enregistrer » est en bas de la fiche, pas dans l’en-tête. Les jours sont une liste de lignes qui ouvrent un `Dialog` (matin et après-midi, `Switch` et `Select`), au lieu d’un interrupteur et de deux champs d’heures par jour. La spécialité est un champ libre avec des puces, au lieu d’une liste déroulante. | Bouton fixe en haut ou en bas après accord ; l’édition dans un `Dialog` évite deux champs d’heures par ligne à 375 px. |
| Grille des horaires | G-Bureau-Medecins | Une plage du matin qui déborde sur l’après-midi (08h–17h) s’affiche « 08h–17h » le matin et « continu » l’après-midi. Les heures proposées vont de 06h à 21h au quart d’heure ; une heure au pas de 5 min venue de l’API reste affichée. | À valider en revue. |
| Tableau des médecins et des comptes, 1280 px avec panneau | G-Bureau-*, BL-G* | La maquette est à 1600 px. À 1280 px, panneau ouvert, la liste fait moins de 768 px : la spécialité et les horaires (ou l’e-mail et la dernière connexion) passent sous le nom (container query `@3xl`), comme pour les patients. | Sans conséquence ; les colonnes reviennent sur un écran plus large. |
| Tableau des médecins | G-Bureau-Medecins | « RDV sem. » compte les RDV non annulés de la semaine en cours (statistiques d’activité), y compris ceux déjà passés. | Confirmer la définition (à venir seulement ?). |
| Liste des comptes | G-Mobile 03, G-Bureau-Comptes | Le rôle est un texte (« Admin · e-mail »), sans pastille de couleur par rôle. Une couleur par rôle n’existe pas dans les jetons. | Proposer trois tons de pastille de rôle (jetons existants ou nouveaux), après accord. |
| Mot de passe temporaire | G-Mobile 06 | Affiché en `font-titre text-titre-section`, espacé (`tracking-widest`), dans une case claire. La maquette utilise une police à chasse fixe, absente du projet. | Garder Bricolage, ou ajouter une police à chasse fixe locale (`app/fonts/`) après accord. |
| Panneau de compte | G-Mobile 06 | Les actions sont des boutons `contour` du kit, avec un espaceur `flex-1` pour aligner le libellé à gauche (`cn()` ne fusionne pas `justify-center` et `justify-start`). | Prop d’alignement sur `Button`, ou composant « ligne d’action » au kit, après accord. |
| Dialogue de désactivation | G-Mobile 05 | Pas de pastille d’icône rouge au-dessus du titre : `Dialog` n’a pas d’emplacement d’icône. Le titre est « Désactiver ce compte ? » avec le nom en description. | Ajouter une prop `icon` à `Dialog` (kit), après accord. |
| Mot de passe à la première connexion | E-Etats | La règle « Différent du temporaire » reste non cochée : seul le serveur la vérifie, et un refus s’affiche au-dessus du champ. | Conforme à la maquette ; à valider. |
| Protection `dernier-admin` | — | Inatteignable par l’API (l’auteur est lui-même un Admin actif) ; gardée par sécurité et testée par `yarn test`. | Aucune. |
| Journal des connexions | regles-auth.md § 9 | Les connexions réussies et échouées ne sont pas inscrites au journal en démo. | À faire au branchement de l’API, ou dans la démo dans un lot dédié. |

## Journal d’audit (`/admin/journal`)

| Écran | Planche | Écart | Piste |
|---|---|---|---|
| Filtres, mobile | J-Mobile 02 | Un seul type d’action à la fois (liste déroulante) au lieu de cases à cocher. | Accepter `type` répété (`?type=A&type=B`) dans `lireFiltresAudit` et la route, avec tests, puis des cases à cocher (kit : groupe de cases à créer, après accord). |
| Filtres, mobile | J-Mobile 02 | « Afficher » sans compteur (maquette : « Afficher 17 actions »). Les deux boutons occupent deux colonnes égales (grille du `Dialog`), au lieu de 1/3 – 2/3. | Requête `taille=1` sur les filtres en cours de choix pour lire `total`. |
| En-tête, mobile | J-Mobile 01, 04 | Les puces de période sont sur l’écran ; utilisateur et type s’ouvrent par le bouton « Filtres » (pastille du nombre de filtres actifs), puis s’affichent en ligne « Filtres : … · Effacer les filtres ». La maquette dessine des puces à chevron et des puces supprimables (✕), absentes du kit (`Chip` est un bouton `aria-pressed`). | Variante « puce supprimable » de `Chip`, après accord. |
| Barre de filtres, ordinateur | J-Bureau, BL-Journal | Pas de recherche (« Patient, RDV, compte… ») ni d’« Exporter CSV » : hors périmètre. La période est une liste déroulante suivie de deux champs date (« Personnalisée »), au lieu d’un bouton « Du 30 nov. au 7 déc. 2026 ▾ ». | Recherche : paramètre `q` dans la route. Export : décision à prendre (il contient des noms de patients). |
| Liste, ordinateur | J-Bureau | Colonnes du kit `AuditRow` : Heure, icône, Par, Action, Élément (maquette : Action puis Par, avec le type sous le libellé) ; une action longue est tronquée. | Ajuster la disposition `colonnes` du kit, après accord. |
| Liste et détail, 1280 px | J-Bureau | Détail ouvert, la liste fait moins de 672 px : elle passe en cartes ; les colonnes reviennent sur un écran plus large. Dans le panneau (380 px), l’avant / après est en blocs empilés (comme J-Mobile 03), pas en tableau. | Sans conséquence ; la maquette est à 1440 px. |
| Pagination | — | 20 actions par page, boutons ‹ › (`Pagination` des patients) : les maquettes n’en montrent pas. | Taille de page à confirmer. |
| Détail | J-Mobile 03, J-Bureau | Un seul `<details>` « Champs inchangés (n) » (maquette mobile : lien « Voir les 6 inchangés »). L’heure est sans secondes (« 08h58 », maquette « 08h58:12 »). Le type est un texte, pas une pastille. | Sans conséquence ; secondes à ajouter dans `lib/format.ts` si utile au support. |
| Détail d’un RDV | — | Pas de lien « Ouvrir la fiche » pour un RDV : le journal ne connaît pas sa date (lien de l’agenda `?date=&rdv=`). | Lire le RDV par son id (`requetes.rendezVousParId`) puis `lienAgenda`. |

## Compte (`/compte`)

| Écran | Planche | Écart | Piste |
|---|---|---|---|
| Écran principal | — (aucune planche) | Informations, mot de passe et déconnexion n’ont pas de maquette : composés avec le kit (`PANNEAU`, `Avatar`, `RadioCards`, `Field`, `PasswordInput`, `Button danger-contour`). | À valider en revue. |
| Apparence | C-Bleu-Mobile 01 | Intégrée à `/compte`, sans sous-page « ‹ Compte › Apparence ». | Sous-page `/compte/apparence` si l’écran s’allonge. |
| Apparence | C-Bleu-Mobile 01 | « Taille du texte » (Normale / Grande) absente : aucune échelle typographique « grande ». | Second jeu de jetons de taille sous `[data-taille="grande"]`, après accord. |
| Apparence | C-Bleu-Mobile 01 | Le thème reste dans le navigateur (« enregistré sur cet appareil ») ; la maquette promet qu’il suit le compte sur tous les appareils. | Brancher `ThemeProvider onThemeChange` sur l’API (`Utilisateur.theme`) et lire le thème du compte à la connexion. |
| Accès, Admin mobile | J-Mobile | Pas d’onglet « Compte » (4 onglets) : le compte s’ouvre par les initiales de l’en-tête du tableau de bord (et sur ordinateur, par la carte profil de la barre latérale). | Sans conséquence. |
| Mot de passe | regles-auth.md § 3 | Les mots de passe actuels faux comptent dans le blocage de la connexion (démo : par e-mail) : 5 échecs bloquent aussi la connexion 15 minutes. | Confirmer avec l’API (règle IP + e-mail). |

## États communs (`app/not-found.tsx`, `app/error.tsx`, `app/global-error.tsx`)

| Écran | Planche | Écart | Piste |
|---|---|---|---|
| 404 | — (aucune planche) | Gabarit de l’accès refusé (`ErrorState`, code 404), dans le layout racine : sans coque ni logo. Sans session, `proxy.ts` redirige d’abord vers la connexion. | À valider en revue. |
| Erreur | E-Etats | Non capturée : rien ne la déclenche sans code de test. Code `ERR-500 · <digest>`, « Réessayer » (`retry`) et « Retour à l’accueil ». | Vérifier à la première erreur réelle, ou ajouter une page de test hors production. |
| Session expirée | E-Etats | « Votre saisie en cours est conservée » n’est pas tenu : sur un 401, `api()` recharge `/connexion?retour=…&expiree=1` et la saisie est perdue. Le message affiché ne promet rien. | Conserver un brouillon côté navigateur poserait un problème de données patient : garder le texte actuel. |
| Session expirée | E-Etats, regles-auth.md § 7 | 30 minutes d’inactivité sur la maquette, 8 h fixes pour le cookie. | Décision à prendre avec l’API. |
| Chargement | E-Etats | Les squelettes sont propres à chaque écran ; aucun `loading.tsx` : sur un réseau lent, la navigation attend le rendu serveur sans retour immédiat. | `app/(app)/loading.tsx` avec `SkeletonList`, après essai. |

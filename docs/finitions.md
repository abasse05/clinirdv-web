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

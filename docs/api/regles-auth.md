# Authentification — règles pour l’API .NET

Cahier des charges de la partie authentification de l’API .NET 10 de CliniRdv, tiré de l’écran de connexion du front (étape 3) et de l’écran « Choisissez votre mot de passe » (E-Etats, lot Administration). La gestion des comptes par l’Admin est décrite dans `regles-comptes.md`.

## Contexte

- Le navigateur ne parle jamais directement à l’API. Il appelle les routes Next.js `/api/...` (modèle BFF), qui relaient vers l’API avec `Authorization: Bearer`. Les jetons restent dans des cookies `httpOnly` posés par le serveur Next.js.
- JSON en camelCase, énumérations en chaînes (`Secretaire`, `Medecin`, `Admin`).
- Erreurs au format `ProblemDetails` (RFC 9457) ; erreurs de validation au format `ValidationProblemDetails`.
- Rôles : Secrétaire, Médecin, Admin. Les comptes ne sont jamais supprimés, seulement désactivés.

## Règles

### 1. Connexion

`POST /auth/connexion` avec `{ email, motDePasse }`.

- **200** : `{ utilisateur: { id, nomComplet, role }, jetons…, doitChangerMotDePasse }`.
- L’e-mail est normalisé (espaces retirés, minuscules) et unique sans distinction de casse.
- Longueurs maximales : 320 caractères pour l’e-mail, 256 pour le mot de passe (le BFF refuse déjà au-delà, en 400).

### 2. Échec : 401 unique et générique

- Même réponse 401, avec le même `detail`, pour un compte inconnu, un mauvais mot de passe, un compte désactivé ou un compte verrouillé. Aucun indice sur l’existence du compte.
- Message attendu par le front : « Adresse e-mail ou mot de passe incorrect. »
- Durée de réponse homogène : le hachage est calculé même si le compte n’existe pas.

### 3. Blocage après plusieurs échecs

- **Le compteur combine l’adresse IP et l’e-mail.** Un blocage par e-mail seul permettrait à un tiers de bloquer volontairement le compte d’un collègue en tapant de faux mots de passe. Le compteur porte donc sur le couple (IP, e-mail) : par exemple 5 échecs en 15 minutes bloquent ce couple pendant 15 minutes. Le même collègue reste libre de se connecter depuis son propre poste.
- En complément, une limite plus large **par IP seule**, tous e-mails confondus, freine les essais en masse sur plusieurs comptes.
- Réponse : **429** en `ProblemDetails`, avec l’en-tête **`Retry-After`** (en secondes). Le front affiche « Trop de tentatives. Réessayez dans N minutes. », N étant calculé depuis `Retry-After`.
- Réponse identique que le compte existe ou non.
- **L’Admin peut débloquer un compte** (remise à zéro des compteurs de ce compte). L’action est inscrite au journal d’audit.

### 4. Mot de passe temporaire

- Il est généré par le serveur à la création du compte ou à une réinitialisation (`regles-comptes.md`, § 2 et 7), et montré une seule fois à l’Admin.
- Il est **valable 24 h**. Passé ce délai, la connexion échoue avec le 401 générique du § 2.
- Une connexion réussie avec ce mot de passe renvoie `doitChangerMotDePasse: true`.
- **Tant que `doitChangerMotDePasse` vaut vrai**, toute route répond **403** avec le type `urn:clinirdv:probleme:mot-de-passe-a-changer` (titre « Mot de passe à changer »).
- Exceptions :
  - `POST /auth/mot-de-passe` (§ 5) ;
  - la déconnexion ;
  - la lecture de la session (`GET /api/auth/session` côté BFF : nom et rôle pour l’écran).
- Côté front :
  - `proxy.ts` redirige toute page vers `/nouveau-mot-de-passe` ;
  - `api()` fait de même sur ce 403.

### 5. Changement de mot de passe

`POST /auth/mot-de-passe` avec `{ actuel?, nouveau }`.

- **Première connexion** (mot de passe temporaire, `doitChangerMotDePasse` vrai) : `{ nouveau }`. Le mot de passe actuel n’est pas redemandé : l’utilisateur vient de le saisir à la connexion, et la session prouve qu’il le connaît. Un `actuel` envoyé est ignoré.
- **Changement volontaire** (écran Compte, `/compte`) : `{ actuel, nouveau }`.
  - `actuel` est **obligatoire et vérifié** avant toute autre règle sur le compte : absent → 400 `errors.actuel` « Saisissez votre mot de passe actuel. » ; faux → 400 `errors.actuel` « Mot de passe actuel incorrect. » (priorité sur « identique »).
  - Chaque mot de passe actuel faux compte comme un échec de connexion (§ 3) : au-delà, **429** avec `Retry-After`. Un changement réussi remet le compteur à zéro.
- **Règles** du nouveau mot de passe (maquette E-Etats, `lib/mot-de-passe.ts`) :
  - de 10 à 256 caractères ;
  - au moins une majuscule et un chiffre ;
  - **différent du mot de passe actuel**. À la première connexion, seul le serveur peut le vérifier (l’écran laisse « Différent du temporaire » non cochée) ; sur l’écran Compte, le navigateur compare les deux saisies (« Différent de l’actuel ») et le serveur le revérifie.
- **Ordre des contrôles** : 401/403 (session, origine) → 400 `errors.actuel` (forme) → 400 `errors.nouveau` (règles) → 429 (blocage) → 400 `errors.actuel` (absent ou faux) → 400 `errors.nouveau` (identique) → 204.
- **204** :
  - le mot de passe est changé et `doitChangerMotDePasse` passe à faux ;
  - les **autres sessions sont révoquées**, et la session courante reçoit un cookie renouvelé ;
  - le changement est journalisé (« Mot de passe changé par l’utilisateur »), sans aucun mot de passe.
- Tests : `lib/mot-de-passe.test.ts`, `lib/server/demo/comptes.test.ts`, `scripts/verif/tests-compte.sh`.

### 6. Pas de « mot de passe oublié » en libre-service

- L’Admin réinitialise le compte : nouveau mot de passe temporaire, et révocation des jetons existants.
- Aucun envoi d’e-mail.

### 7. Durée de session (à trancher)

- La maquette parle de **30 minutes d’inactivité** ; la session actuelle du front dure **8 h fixes**. Choisir l’une des deux règles et l’aligner côté API et côté cookie Next.js.
- Jeton d’accès court, jeton de rafraîchissement avec rotation.

### 8. Révocation

- **Désactivation**, **changement de rôle** ou **réinitialisation du mot de passe** par l’Admin : révocation immédiate de toutes les sessions du compte (jetons de rafraîchissement, et jetons d’accès par un numéro de génération, ou `security stamp` d’ASP.NET Core Identity).
- **Changement de son propre mot de passe** : révocation des autres sessions.
- **Déconnexion** : révocation du jeton de rafraîchissement.
- **Démo** :
  - le cookie signé porte la génération de session du compte (`gen`) ;
  - chaque action ci-dessus fait avancer cette génération ;
  - `lireEtatSession` (`lib/server/session.ts`) refuse un cookie d’une génération ancienne, ou d’un compte désactivé. Les pages renvoient alors vers `/connexion?expiree=1`, les routes répondent 401.
  - `proxy.ts` ne lit que le cookie : la vérification complète se fait dans les layouts et les routes.

### 9. Journal d’audit

- À inscrire : connexion réussie, échec, blocage, déblocage par l’Admin, changement et réinitialisation de mot de passe, avec horodatage et adresse IP.
- Jamais le mot de passe, jamais un jeton.

### 10. Stockage des mots de passe

- Hachage fort : PBKDF2 (ASP.NET Core Identity) ou Argon2id.

### 11. Compte connecté

`GET /auth/compte` → `{ id, nomComplet, email, role }` (type `MonCompte`, écran Compte).

- Tous les rôles. Le compte est toujours celui du jeton, jamais un paramètre.
- Jamais de mot de passe, d’empreinte ni de jeton dans la réponse.
- **401** sans session valide (ou compte disparu).
- La préférence de thème reste dans le navigateur (`localStorage`) tant que l’API ne l’enregistre pas (`Utilisateur.theme`, `ThemeProvider` `onThemeChange`) : voir `docs/finitions.md`.

## Côté front, au branchement de l’API

- **Changement du mot de passe à la première connexion** (planche E-Etats, « Choisissez votre mot de passe ») : déjà en place.
  - Quand la réponse de connexion porte `doitChangerMotDePasse`, `FormulaireConnexion` redirige vers `/nouveau-mot-de-passe`. Le cookie de session porte alors le drapeau `mdp`, et `proxy.ts` ramène toute page vers cet écran.
  - Au branchement, `lib/server/session.ts` devra lire ce drapeau dans la réponse de l’API.
- **`Retry-After`** : `lib/server/relais-api.ts` devra transmettre cet en-tête quand l’API répond 429. Le front sait déjà le lire (`ApiError.retryAfter`).
- **Mode démo** : la simulation du blocage (`lib/server/comptes-demo.ts`) disparaît avec lui. Elle ne compte que par e-mail, pour pouvoir tester l’écran ; elle ne suit pas la règle IP + e-mail ci-dessus.

# Authentification — règles pour l’API .NET

Cahier des charges de la partie authentification de l’API .NET 10 de CliniRdv, tiré de l’écran de connexion du front (étape 3).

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

- Créé par l’Admin à la création du compte ou à une réinitialisation, valable un temps limité (par exemple 72 h).
- Tant que `doitChangerMotDePasse` vaut vrai, toute route répond **403** avec un `type` dédié, sauf le changement de mot de passe et la déconnexion.

### 5. Changement de mot de passe

`POST /auth/mot-de-passe` avec `{ actuel, nouveau }`.

- Règles (maquette E-Etats) : 10 caractères minimum, une majuscule, un chiffre, différent du mot de passe temporaire (ou de l’actuel).
- Erreurs : **400** `ValidationProblemDetails`, avec un tableau `errors` par champ.

### 6. Pas de « mot de passe oublié » en libre-service

- L’Admin réinitialise le compte : nouveau mot de passe temporaire, et révocation des jetons existants.
- Aucun envoi d’e-mail.

### 7. Durée de session (à trancher)

- La maquette parle de **30 minutes d’inactivité** ; la session actuelle du front dure **8 h fixes**. Choisir l’une des deux règles et l’aligner côté API et côté cookie Next.js.
- Jeton d’accès court, jeton de rafraîchissement avec rotation.

### 8. Révocation

- Désactivation d’un compte : révocation immédiate de ses jetons de rafraîchissement.
- Déconnexion : révoque le jeton de rafraîchissement.

### 9. Journal d’audit

- À inscrire : connexion réussie, échec, blocage, déblocage par l’Admin, changement et réinitialisation de mot de passe, avec horodatage et adresse IP.
- Jamais le mot de passe, jamais un jeton.

### 10. Stockage des mots de passe

- Hachage fort : PBKDF2 (ASP.NET Core Identity) ou Argon2id.

## Côté front, au branchement de l’API

- **Changement du mot de passe à la première connexion** (planche E-Etats, « Choisissez votre mot de passe ») : quand la réponse de connexion porte `doitChangerMotDePasse`, `FormulaireConnexion` redirigera vers cet écran au lieu de la page demandée.
- **`Retry-After`** : `lib/server/relais-api.ts` devra transmettre cet en-tête quand l’API répond 429. Le front sait déjà le lire (`ApiError.retryAfter`).
- **Mode démo** : la simulation du blocage (`lib/server/comptes-demo.ts`) disparaît avec lui. Elle ne compte que par e-mail, pour pouvoir tester l’écran ; elle ne suit pas la règle IP + e-mail ci-dessus.

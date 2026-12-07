# En-têtes HTTP de sécurité — règles pour l’API .NET

Ce que l’API .NET 10 doit renvoyer, et ce qu’elle n’a pas à gérer, dans le modèle BFF de CliniRdv.

## Contexte

- Le navigateur ne parle jamais à l’API. Il appelle les routes Next.js `/api/...`, qui relaient vers l’API avec `Authorization: Bearer` (`lib/server/relais-api.ts`).
- Les en-têtes de sécurité vus par le navigateur sont posés **par Next.js**, pas par l’API :
  - pages HTML : CSP à nonce (`proxy.ts`) ;
  - toutes les réponses : `Referrer-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Permissions-Policy`, HSTS en production (`next.config.ts`) ;
  - routes `/api/*` : `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` et `Cache-Control: no-store`.
- Le relais ne recopie qu’une **liste fermée** d’en-têtes de l’API vers le navigateur : `Content-Type`, `ETag`, `Retry-After`, `Location`. Tout autre en-tête de l’API (`Set-Cookie`, `Server`, CORS…) est ignoré.

## Règles

### 1. Du JSON, rien d’autre

- Corps uniquement en `application/json` ou `application/problem+json` (RFC 9457), avec `charset=utf-8`.
- Aucune page HTML, y compris pour les erreurs (404, 405, 500) : `ProblemDetails` partout. En production, ni page d’exception développeur, ni Swagger UI exposée.

### 2. En-têtes de réponse

L’API reste joignable depuis le réseau interne : elle se protège comme si un navigateur pouvait l’atteindre.

| En-tête | Valeur |
|---|---|
| `X-Content-Type-Options` | `nosniff` |
| `Cache-Control` | `no-store` (données patients et données propres à l’utilisateur) |
| `Content-Security-Policy` | `default-src 'none'; frame-ancestors 'none'` |
| `Referrer-Policy` | `no-referrer` |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains`, seulement si l’API écoute en TLS (`UseHsts`, jamais en développement) |

### 3. En-têtes à ne pas renvoyer

- Pas de `Server` : Kestrel `AddServerHeader = false`.
- Pas de `X-Powered-By` ni de version de framework.
- **Aucun en-tête CORS** (`Access-Control-Allow-*`) : seul le serveur Next.js appelle l’API, jamais un navigateur. Ne pas appeler `UseCors`.
- Pas de `Set-Cookie` : la session vit dans les cookies posés par Next.js (`lib/server/session.ts`), et l’API ne renvoie ses jetons que dans le corps de `POST /auth/connexion` et du rafraîchissement.

### 4. Ressources versionnées

- `ETag: "<version>"` sur les lectures et les mutations d’une ressource versionnée (voir `regles-rendez-vous.md`, § 6). C’est le seul en-tête métier relayé avec `Retry-After` (429) et `Location` (201).

### 5. Aucune donnée sensible dans les en-têtes ni les journaux

- Ni jeton, ni donnée patient dans les en-têtes, les URL (paramètres de requête) ou les journaux. Les identifiants techniques (GUID) suffisent.

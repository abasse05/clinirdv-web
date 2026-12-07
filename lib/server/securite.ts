/*
 * En-têtes de sécurité HTTP : Content Security Policy (CSP) à nonce et en-têtes statiques.
 *
 * Utilisé par proxy.ts (CSP par requête) et par next.config.ts (en-têtes statiques).
 * Module volontairement SANS `import "server-only"` : next.config.ts est chargé par Node
 * hors du bundler, où le paquet `server-only` lève une erreur. Il ne contient aucun secret
 * et ne doit être importé par aucun écran ni composant (règle no-restricted-imports sur lib/server).
 *
 * Règles d'usage : section « En-têtes de sécurité » de CLAUDE.md.
 */

type EnTete = { key: string; value: string };

/** Nonce de 128 bits, en base64, neuf à chaque requête. */
export function genererNonce(): string {
  const octets = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...octets));
}

/**
 * Requête adressée à la machine locale ? Alors pas de `upgrade-insecure-requests`
 * (Safari passerait http://localhost en https et `yarn start` ne chargerait plus rien).
 * Hôte lu comme dans `origineAutorisee` (X-Forwarded-Host derrière un reverse proxy, sinon Host) :
 * `nextUrl.hostname` reflète la configuration du serveur, pas la requête. Un hôte forgé ne prive
 * de la directive que son propre émetteur.
 */
export function requeteLocale(enTetes: Headers): boolean {
  const hote = (enTetes.get("x-forwarded-host") ?? enTetes.get("host") ?? "").split(",")[0].trim().toLowerCase();
  const nom = hote.replace(/:\d+$/, "");
  return nom === "localhost" || nom === "127.0.0.1" || nom === "[::1]";
}

/**
 * CSP d'une page HTML.
 * - Scripts : nonce + 'strict-dynamic' (les scripts chargés par un script de confiance le sont aussi) ;
 *   'unsafe-eval' en développement seulement (React reconstruit les piles d'erreur serveur avec eval).
 * - Styles en production : les éléments <style>/<link> exigent le nonce (style-src-elem), les attributs
 *   style="" restent permis (style-src-attr), car un nonce ne peut pas les couvrir (Spinner, Logo,
 *   AppShell…). `style-src 'self' 'unsafe-inline'` ne sert que de repli aux navigateurs qui ignorent
 *   -elem/-attr.
 * - Styles en développement : 'unsafe-inline' seul (overlay de Next, CSS de Turbopack et devtools
 *   TanStack injectent des <style> sans nonce).
 */
export function construireCsp(nonce: string, options: { dev: boolean; upgrade: boolean }): string {
  const { dev, upgrade } = options;
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    ...(dev ? [] : [`style-src-elem 'self' 'nonce-${nonce}'`, "style-src-attr 'unsafe-inline'"]),
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(upgrade ? ["upgrade-insecure-requests"] : []),
  ];
  return directives.join("; ");
}

/**
 * Fonctionnalités du navigateur dont l'application n'a pas besoin. Chacune doit figurer dans la liste de Chromium
 * (`services/network/public/cpp/permissions_policy/permissions_policy_features.json5`), sinon la console affiche
 * « Unrecognized feature ». Vérifié en décembre 2026 ; `hid`, `serial` et `usb` dépendent de fonctionnalités stables.
 * `browsing-topics` est retiré : Chrome a abandonné l'API Topics et ne reconnaît plus ce nom.
 */
const PERMISSIONS_DESACTIVEES = [
  "accelerometer",
  "camera",
  "display-capture",
  "geolocation",
  "gyroscope",
  "hid",
  "magnetometer",
  "microphone",
  "midi",
  "payment",
  "serial",
  "usb",
];

/** En-têtes posés sur toutes les réponses (next.config.ts). HSTS en production uniquement. */
export function entetesSecurite(production: boolean): EnTete[] {
  return [
    { key: "Referrer-Policy", value: "same-origin" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Permissions-Policy", value: PERMISSIONS_DESACTIVEES.map((f) => `${f}=()`).join(", ") },
    ...(production ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
  ];
}

/**
 * Filet de sécurité des routes /api/* (JSON uniquement) : aucune ressource chargeable, jamais en cache.
 * Les route handlers posent déjà `Cache-Control: no-store` ; ceci couvre aussi les 404 de Next.
 */
export const ENTETES_API: EnTete[] = [
  { key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" },
  { key: "Cache-Control", value: "no-store" },
];

/** Cache des pages connectées : rien de conservé par le navigateur (données patients). */
export const CACHE_PRIVE = "private, no-store";

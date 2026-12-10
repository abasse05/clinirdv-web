import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/*
 * Règle locale clinirdv/pas-de-couleur-en-dur
 * Les couleurs passent uniquement par les jetons de app/globals.css (voir CLAUDE.md).
 * Trois cas signalés :
 *   1. classe de la palette Tailwind par défaut : bg-blue-500, text-white… ;
 *   2. couleur arbitraire dans une classe : bg-[#fff], bg-[oklch(…)], shadow-[…rgba(…)] ;
 *   3. chaîne qui n'est qu'une couleur (styles en ligne, props SVG) : "#B4532F", "rgb(…)".
 */
const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|mauve|olive|mist|taupe";
const UTILITAIRES =
  "bg|text|border(?:-[xytrblse])?|ring|ring-offset|outline|fill|stroke|from|via|to|divide|placeholder|caret|accent|decoration|shadow";
const FONCTIONS_COULEUR = "rgba?|hsla?|oklch|oklab|lab|lch|hwb";

const RE_PALETTE = new RegExp(`^(?:${UTILITAIRES})-(?:(?:${PALETTE})-(?:50|[1-9]00|950)|black|white)(?:/\\d{1,3})?$`);
const RE_ARBITRAIRE = new RegExp(`\\[[^\\]]*(?:#[0-9a-fA-F]{3,8}\\b|(?:${FONCTIONS_COULEUR})\\()`, "i");
const RE_HEX_SEUL = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const RE_FONCTION_SEULE = new RegExp(`^(?:${FONCTIONS_COULEUR})\\(`, "i");

/*
 * Règle locale clinirdv/pas-de-typo-arbitraire
 * La typographie passe par l'échelle de app/globals.css (CLAUDE.md, « Typographie ») :
 * text-detail, text-corps, text-titre-section… ; interligne et espacement par les classes standard
 * (leading-tight, tracking-wider…). Signalés, variantes comprises (lg:, hover:…) :
 *   1. taille arbitraire : text-[13px], text-[1.2rem], text-[length:…], text-[clamp(…)] ;
 *   2. tout interligne arbitraire : leading-[1.1] ;
 *   3. tout espacement arbitraire : tracking-[-0.02em] ;
 *   4. toute taille standard de Tailwind : text-xs, text-sm, text-base, text-lg, text-xl à text-9xl,
 *      avec ou sans interligne accolé (text-sm/6). L'échelle par défaut est désactivée dans
 *      app/globals.css (--text-*: initial) : ces classes ne produiraient plus aucun style.
 * Les couleurs arbitraires text-[#…] restent du ressort de pas-de-couleur-en-dur.
 * Exceptions : aucune pour les classes, kit compris. Seules les classes sont lues : la taille
 * calculée de Logo.tsx (style={{ fontSize }}, proportionnelle à sa prop size) n'est pas visée.
 */
// Testées sur la classe brute : début de chaîne ou fin de variante (« lg: », « [&>p]: »), « ! » facultatif.
const RE_TAILLE_ARBITRAIRE = /(?:^|:)!?text-\[(?:length:|\d|\.\d|calc\(|clamp\(|min\(|max\()/;
const RE_LEADING_TRACKING_ARBITRAIRE = /(?:^|:)!?(?:leading|tracking)-\[/;
const RE_TAILLE_STANDARD = /(?:^|:)!?text-(?:xs|sm|base|lg|[2-9]?xl)(?:\/[^\s!]+)?!?$/;

const clinirdv = {
  rules: {
    "pas-de-couleur-en-dur": {
      meta: {
        type: "problem",
        docs: { description: "Interdit les couleurs en dur : utiliser les jetons de app/globals.css." },
        schema: [
          {
            type: "object",
            properties: {
              autorises: { type: "array", items: { type: "string" } },
              valeursSeulesAutorisees: { type: "boolean" },
            },
            additionalProperties: false,
          },
        ],
        messages: {
          classe: "Couleur en dur « {{valeur}} » : utiliser une classe de jeton (bg-action, text-encre, border-filet…).",
          valeur: "Couleur en dur « {{valeur}} » : utiliser une variable de jeton (var(--action), var(--encre)…).",
        },
      },
      create(context) {
        const options = context.options[0] ?? {};
        const autorises = new Set(options.autorises ?? []);

        const verifier = (node, texte) => {
          const nu = texte.trim();
          // Cas 3 : la chaîne entière est une couleur.
          if (RE_HEX_SEUL.test(nu) || RE_FONCTION_SEULE.test(nu)) {
            if (!options.valeursSeulesAutorisees) {
              context.report({ node, messageId: "valeur", data: { valeur: nu } });
            }
            return;
          }
          // Cas 1 et 2 : chaîne de classes.
          for (const brute of texte.split(/\s+/)) {
            if (!brute) continue;
            // Retire les variantes (hover:, lg:…) et le « ! » d'importance.
            const classe = brute.slice(brute.lastIndexOf(":") + 1).replace(/^!/, "");
            if (autorises.has(classe)) continue;
            if (RE_PALETTE.test(classe) || RE_ARBITRAIRE.test(brute)) {
              context.report({ node, messageId: "classe", data: { valeur: brute } });
            }
          }
        };

        return {
          Literal: (node) => typeof node.value === "string" && verifier(node, node.value),
          TemplateElement: (node) => verifier(node, node.value.cooked ?? ""),
        };
      },
    },
    "pas-de-typo-arbitraire": {
      meta: {
        type: "problem",
        docs: {
          description:
            "Interdit les tailles standard de Tailwind et les tailles, interlignes et espacements arbitraires : utiliser l'échelle de app/globals.css.",
        },
        schema: [],
        messages: {
          classe:
            "Typographie arbitraire « {{valeur}} » : utiliser un jeton (text-detail, text-corps, text-titre-section…) ou une classe standard (leading-tight, tracking-wider…). Voir CLAUDE.md, « Typographie ».",
          standard:
            "Taille Tailwind standard « {{valeur}} » : l’échelle par défaut est désactivée. Utiliser un jeton (text-mini, text-detail, text-corps, text-saisie, text-titre-section…). Voir CLAUDE.md, « Typographie ».",
        },
      },
      create(context) {
        const verifier = (node, texte) => {
          for (const brute of texte.split(/\s+/)) {
            if (!brute) continue;
            if (RE_TAILLE_ARBITRAIRE.test(brute) || RE_LEADING_TRACKING_ARBITRAIRE.test(brute)) {
              context.report({ node, messageId: "classe", data: { valeur: brute } });
            } else if (RE_TAILLE_STANDARD.test(brute)) {
              context.report({ node, messageId: "standard", data: { valeur: brute } });
            }
          }
        };

        return {
          Literal: (node) => typeof node.value === "string" && verifier(node, node.value),
          TemplateElement: (node) => verifier(node, node.value.cooked ?? ""),
        };
      },
    },
  },
};

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
    ignores: ["app/kit/**"], // pages vitrines
    plugins: { clinirdv },
    rules: { "clinirdv/pas-de-couleur-en-dur": "error" },
  },
  {
    // Échelle typographique : kit compris, sans exclusion (le kit montre l'exemple).
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
    plugins: { clinirdv },
    rules: { "clinirdv/pas-de-typo-arbitraire": "error" },
  },
  {
    files: ["components/ui/Switch.tsx"], // pastille blanche de l'interrupteur
    rules: { "clinirdv/pas-de-couleur-en-dur": ["error", { autorises: ["bg-white"] }] },
  },
  {
    files: ["components/theme/ThemeSwitcher.tsx"], // pastilles d'aperçu des deux thèmes
    rules: { "clinirdv/pas-de-couleur-en-dur": ["error", { valeursSeulesAutorisees: true }] },
  },
  /*
   * Frontières des données (CLAUDE.md, « Données et état ») :
   * - les écrans passent par lib/services/* ; lib/demo.ts n'est lu que par /kit et le magasin du serveur ;
   * - les composants, services et requêtes s'exécutent dans le navigateur : rien de lib/server/.
   * Les pages et layouts (app) gardent l'accès à lib/server/session et lib/server/horloge.
   */
  {
    files: ["app/(app)/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["@/lib/demo", "**/lib/demo"], message: "Un écran n’importe jamais lib/demo.ts : passer par lib/services/*." },
            { group: ["@/lib/server/demo/*", "**/lib/server/demo/*"], message: "Le magasin de démo est réservé aux routes /api." },
          ],
        },
      ],
    },
  },
  {
    files: ["components/**/*.{ts,tsx}", "lib/services/**/*.ts", "lib/query/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["@/lib/demo", "**/lib/demo"], message: "lib/demo.ts est réservé à /kit et à lib/server/demo/." },
            { group: ["@/lib/server/*", "@/lib/server/**", "**/lib/server/*"], message: "Code exécuté dans le navigateur : passer par une route /api et lib/services/*." },
          ],
        },
      ],
    },
  },
  // Remplace les exclusions par défaut d'eslint-config-next (.next, out, build, next-env.d.ts).
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "node_modules/**",
    ".yarn/**",
    "next-env.d.ts",
    "docs/**", // export HTML du prototype (docs/maquettes/prototype/)
  ]),
]);

import type { Metadata } from "next";
import { headers } from "next/headers";
import localFont from "next/font/local";
import { ThemeProvider, themeInitScript } from "@/components/theme/ThemeProvider";
import { ToastProvider } from "@/components/ui/Toast";
import "./globals.css";

// Polices hébergées dans le projet (aucun appel à Google Fonts au chargement).
const bricolage = localFont({
  src: "./fonts/BricolageGrotesque-latin-wght.woff2",
  weight: "200 800",
  variable: "--font-bricolage",
  display: "swap",
});

const figtree = localFont({
  src: "./fonts/Figtree-latin-wght.woff2",
  weight: "300 900",
  variable: "--font-figtree",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "CliniRdv", template: "%s · CliniRdv" },
  description: "Prise de rendez-vous — Clinique Les Palmiers, Cocody",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Nonce de la CSP, posé par proxy.ts. Le lire rend toutes les pages dynamiques : c'est voulu
  // (un nonce change à chaque requête). Tout script inline écrit à la main doit le porter.
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html lang="fr" data-theme="terracotta" className={`${bricolage.variable} ${figtree.variable}`} suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <ThemeProvider>
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

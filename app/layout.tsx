import type { Metadata } from "next";
import { headers } from "next/headers";
import { ThemeProvider, themeInitScript } from "@/components/theme/ThemeProvider";
import { ToastProvider } from "@/components/ui/Toast";
import { classesPolices } from "./fonts/polices";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "CliniRdv", template: "%s · CliniRdv" },
  description: "Prise de rendez-vous — Clinique Les Palmiers, Cocody",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Nonce de la CSP, posé par proxy.ts. Le lire rend toutes les pages dynamiques : c'est voulu
  // (un nonce change à chaque requête). Tout script inline écrit à la main doit le porter.
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html lang="fr" data-theme="terracotta" className={classesPolices} suppressHydrationWarning>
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

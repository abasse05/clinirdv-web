import type { ReactNode } from "react";
import { HorlogeProvider } from "@/components/horloge/HorlogeProvider";
import { QueryProvider } from "@/components/query/QueryProvider";
import { SessionAppShell, SessionProvider } from "@/components/session/SessionProvider";
import { horlogeFigee } from "@/lib/server/horloge";
import { exigerSession } from "@/lib/server/session";

/**
 * Layout des écrans connectés. Le proxy redirige déjà sans session ;
 * cette vérification est le second verrou, côté rendu : elle revérifie le compte (session révoquée,
 * mot de passe temporaire à changer), ce que le proxy, qui ne lit que le cookie, ne fait pas.
 * Fournit aussi l'horloge (figée en mode démo) et le cache de données (TanStack Query).
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await exigerSession();

  return (
    <SessionProvider session={session}>
      <HorlogeProvider figee={horlogeFigee()} initial={new Date().toISOString()}>
        <QueryProvider>
          <SessionAppShell>{children}</SessionAppShell>
        </QueryProvider>
      </HorlogeProvider>
    </SessionProvider>
  );
}

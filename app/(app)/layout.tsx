import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { HorlogeProvider } from "@/components/horloge/HorlogeProvider";
import { QueryProvider } from "@/components/query/QueryProvider";
import { SessionAppShell, SessionProvider } from "@/components/session/SessionProvider";
import { ROUTE_CONNEXION } from "@/lib/navigation";
import { horlogeFigee } from "@/lib/server/horloge";
import { lireSession } from "@/lib/server/session";

/**
 * Layout des écrans connectés. Le proxy redirige déjà sans session ;
 * cette vérification est le second verrou, côté rendu.
 * Fournit aussi l'horloge (figée en mode démo) et le cache de données (TanStack Query).
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await lireSession();
  if (!session) redirect(ROUTE_CONNEXION);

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

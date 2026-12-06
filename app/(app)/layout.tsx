import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { SessionAppShell, SessionProvider } from "@/components/session/SessionProvider";
import { ROUTE_CONNEXION } from "@/lib/navigation";
import { lireSession } from "@/lib/server/session";

/**
 * Layout des écrans connectés. Le proxy redirige déjà sans session ;
 * cette vérification est le second verrou, côté rendu.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await lireSession();
  if (!session) redirect(ROUTE_CONNEXION);

  return (
    <SessionProvider session={session}>
      <SessionAppShell>{children}</SessionAppShell>
    </SessionProvider>
  );
}

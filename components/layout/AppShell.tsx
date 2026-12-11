"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { initiales } from "@/lib/format";
import { NAVIGATION, ROUTE_COMPTE, entreeActive, isActive } from "@/lib/navigation";
import { ROLE_LIBELLES, type SessionUtilisateur } from "@/lib/types";
import { Logo } from "@/components/brand/Logo";
import { BandeTissee } from "@/components/brand/Motif";
import { Icon } from "@/components/icons/Icon";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";

type ShellProps = {
  session: SessionUtilisateur;
  /** Clinique affichée sous le logo. */
  clinique?: string;
  onLogout?: () => void;
  /** Chemin actif forcé (utile pour les démonstrations). Sinon : URL courante. */
  pathname?: string;
  children: ReactNode;
};

/**
 * Coque de l'application : barre latérale sur ordinateur (≥ 1024 px),
 * barre d'onglets flottante en bas sur mobile et tablette.
 * Le contenu de navigation dépend du rôle de la session.
 */
export function AppShell({ session, clinique = "Clinique Les Palmiers – Cocody", onLogout, pathname, children }: ShellProps) {
  const current = usePathname();
  const path = pathname ?? current ?? "/";
  return (
    <div className="min-h-screen bg-fond lg:flex">
      <Sidebar session={session} clinique={clinique} onLogout={onLogout} pathname={path} />
      <div className="min-w-0 flex-1 pb-[calc(var(--tabbar-encombrement)+22px)] lg:pb-0">{children}</div>
      <TabBar session={session} pathname={path} />
    </div>
  );
}

export function Sidebar({
  session,
  clinique,
  onLogout,
  pathname,
  className,
}: {
  session: SessionUtilisateur;
  clinique: string;
  onLogout?: () => void;
  pathname: string;
  className?: string;
}) {
  const items = NAVIGATION[session.role].sidebar;
  return (
    <aside
      className={cn(
        "hidden w-64 shrink-0 flex-col bg-structure text-sur-structure lg:sticky lg:top-0 lg:flex lg:h-screen",
        className,
      )}
    >
      <BandeTissee />
      <div className="flex flex-1 flex-col gap-8 overflow-y-auto px-5 py-7">
        <div>
          <Logo surface="sombre" />
          <p className="mt-2 text-detail text-structure-texte-2">{clinique}</p>
        </div>
        <nav aria-label="Navigation principale" className="flex flex-col gap-1.5">
          {items.map((item) => {
            const active = entreeActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-[50px] items-center gap-3 rounded-[18px] px-4 text-corps font-bold transition-colors",
                  active ? "bg-accent-pale text-structure" : "text-sur-structure/90 hover:bg-voile",
                )}
              >
                <Icon name={item.icon} size={20} strokeWidth={1.9} />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto flex flex-col gap-3">
          <ThemeSwitcher surface="sombre" orientation="vertical" />
          <div className="flex items-center gap-2 rounded-[20px] bg-voile p-2">
            {/* Carte profil : lien vers le compte (infos, thème, mot de passe). */}
            <Link
              href={ROUTE_COMPTE}
              aria-current={isActive(pathname, ROUTE_COMPTE) ? "page" : undefined}
              className="group flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl px-1.5 py-1.5 transition-colors hover:bg-voile"
            >
              <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-pale font-bold text-structure">
                {initiales(session.nomComplet)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="sr-only">Mon compte : </span>
                <span className="block truncate text-corps font-bold group-hover:underline">{session.nomComplet}</span>
                <span className="block text-detail text-structure-texte-2">{ROLE_LIBELLES[session.role]}</span>
              </span>
            </Link>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                aria-label="Se déconnecter"
                className="flex size-10 items-center justify-center rounded-xl text-structure-texte-2 hover:bg-voile hover:text-sur-structure"
              >
                <Icon name="logout" size={18} />
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}

export function TabBar({ session, pathname, className }: { session: SessionUtilisateur; pathname: string; className?: string }) {
  const items = NAVIGATION[session.role].tabs;
  return (
    <nav
      aria-label="Navigation principale"
      className={cn(
        "fixed inset-x-3.5 bottom-[var(--tabbar-marge)] z-40 grid h-[var(--tabbar-hauteur)] gap-1 rounded-[28px] bg-encre p-2 shadow-lg lg:hidden",
        className,
      )}
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((item) => {
        const active = entreeActive(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 rounded-[20px] text-mini font-bold transition-colors",
              active ? "bg-accent-pale text-encre" : "text-fond/70 hover:text-fond",
            )}
          >
            <Icon name={item.icon} size={22} strokeWidth={1.9} />
            {item.short}
          </Link>
        );
      })}
    </nav>
  );
}

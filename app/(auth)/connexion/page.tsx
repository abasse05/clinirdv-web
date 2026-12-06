import type { Metadata } from "next";
import { Logo } from "@/components/brand/Logo";

export const metadata: Metadata = { title: "Connexion" };

/** Page provisoire : l'écran de connexion fidèle au prototype arrive à l'étape 3. */
export default function ConnexionPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-surface px-6 text-center">
      <Logo size={56} />
      <h1 className="font-titre text-[28px] font-extrabold text-encre">Connexion</h1>
      <p className="max-w-md text-texte-2">Écran en cours de conception.</p>
    </main>
  );
}

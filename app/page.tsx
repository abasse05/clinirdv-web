import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { TrianglesVides } from "@/components/brand/Motif";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-surface px-6 text-center">
      <Logo size={56} />
      <TrianglesVides />
      <p className="max-w-md text-texte-2">
        Front de CliniRdv en construction. Le kit de composants et les deux thèmes sont visibles sur la page dédiée.
      </p>
      <Link
        href="/kit"
        className="inline-flex h-14 items-center rounded-bouton bg-action px-6 font-bold text-sur-action hover:bg-action-fonce"
      >
        Ouvrir le kit de composants
      </Link>
    </main>
  );
}

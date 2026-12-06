import { EmptyState } from "@/components/ui/States";

/**
 * Page provisoire de l'étape 2 : signale l'écran à venir et ses planches du prototype.
 * Temporaire : à supprimer quand le dernier écran sera livré.
 */
export function EcranAVenir({ titre, planches }: { titre: string; planches: readonly string[] }) {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-3xl items-center justify-center px-4 py-8 sm:px-6">
      <h1 className="sr-only">{titre}</h1>
      <EmptyState
        title="Écran à venir"
        description={
          <>
            {titre} — planches du prototype : {planches.join(", ")}.
            <br />
            Version Bleu médical : BL-*.
          </>
        }
      />
    </main>
  );
}

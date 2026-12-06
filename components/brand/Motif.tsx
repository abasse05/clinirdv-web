import { useId } from "react";

/**
 * Motif tissé, inspiré des textiles ouest-africains.
 * Règle d'usage : en-têtes, séparateurs et états vides uniquement,
 * jamais en fond plein ni derrière du texte.
 */
export function BandeTissee({ height = 14 }: { height?: number }) {
  const id = useId();
  return (
    <svg width="100%" height={height} aria-hidden="true" className="block">
      <defs>
        <pattern id={id} width="56" height="14" patternUnits="userSpaceOnUse">
          <rect width="56" height="14" fill="var(--structure)" />
          <rect width="14" height="14" fill="var(--action)" />
          <path d="M14 14L21 0L28 14Z" fill="var(--accent)" />
          <rect x="30" y="5" width="24" height="4" fill="var(--accent-pale)" />
        </pattern>
      </defs>
      <rect width="100%" height={height} fill={`url(#${id})`} />
    </svg>
  );
}

/** Zigzag fin pour séparer deux zones (pause déjeuner, sections). */
export function Zigzag({ width = 60 }: { width?: number }) {
  const points = Array.from({ length: Math.floor(width / 5) + 1 }, (_, i) => `${i * 5} ${i % 2 ? 0 : 8}`);
  return (
    <svg width={width} height="8" aria-hidden="true">
      <polyline points={points.join(" ")} fill="none" stroke="var(--accent)" strokeWidth="1.5" />
    </svg>
  );
}

/** Trois triangles : signature des états vides. */
export function TrianglesVides() {
  return (
    <svg width="96" height="40" aria-hidden="true">
      <path d="M0 40L16 8L32 40Z" fill="var(--accent)" />
      <path d="M32 40L48 8L64 40Z" fill="var(--action)" />
      <path d="M64 40L80 8L96 40Z" fill="var(--structure)" />
    </svg>
  );
}

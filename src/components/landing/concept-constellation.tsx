"use client";

import dynamic from "next/dynamic";

const Canvas = dynamic(() => import("./concept-constellation-canvas"), { ssr: false });

/**
 * 3D concept constellation with a static CSS fallback underneath, so the
 * hero still looks intentional before/without WebGL. Decorative only.
 */
export function ConceptConstellation() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <div className="absolute left-1/2 top-1/2 size-[min(72%,520px)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-brand/15" />
      <div className="absolute left-1/2 top-1/2 size-[min(52%,380px)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-brand/20" />
      <div className="absolute left-1/2 top-1/2 size-[min(60%,440px)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(232,185,106,.16),transparent_65%)] blur-2xl" />
      <Canvas />
    </div>
  );
}

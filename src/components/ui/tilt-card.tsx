"use client";

import { type CSSProperties, type PointerEvent, type ReactNode, useRef } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";

/**
 * Pointer-tracked 3D tilt wrapper. Capped angle, spring-smoothed,
 * disabled for reduced motion and coarse pointers (touch).
 * Content is fully visible without JS interaction.
 */
export function TiltCard({
  children,
  className = "",
  maxTilt = 12,
}: {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
}) {
  const reduceMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const rotateX = useSpring(useMotionValue(0), { stiffness: 220, damping: 22, mass: 0.6 });
  const rotateY = useSpring(useMotionValue(0), { stiffness: 220, damping: 22, mass: 0.6 });

  function handleMove(event: PointerEvent<HTMLDivElement>) {
    if (reduceMotion || event.pointerType !== "mouse") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - bounds.left) / bounds.width;
    const py = (event.clientY - bounds.top) / bounds.height;
    rotateY.set((px - 0.5) * 2 * maxTilt);
    rotateX.set((0.5 - py) * 2 * maxTilt);
    ref.current?.style.setProperty("--glare-x", `${px * 100}%`);
    ref.current?.style.setProperty("--glare-y", `${py * 100}%`);
  }

  function reset() {
    rotateX.set(0);
    rotateY.set(0);
  }

  return (
    <div className="tilt-scene h-full">
      <motion.div
        ref={ref}
        className={`tilt-inner group relative h-full ${className}`}
        style={{ rotateX, rotateY } as CSSProperties}
        onPointerMove={handleMove}
        onPointerLeave={reset}
      >
        {children}
        <span className="tilt-glare" aria-hidden="true" />
      </motion.div>
    </div>
  );
}

"use client";

/**
 * AnimateBox.dev — Orbiting Dot Grid (React)
 * https://animatebox.dev
 *
 * Canvas grid of dots that brighten, scale, and orbit near the pointer.
 * Client component — mount on a sized container (needs real width + height).
 * © AnimateBox.dev — free / licensed use per product terms.
 */

import { useEffect, useRef } from "react";
import { createOrbitingDotGrid } from "./orbiting-dot-grid.js";
import "./OrbitingDotGrid.css";

/**
 * @param {{
 *   dotColor?: string,
 *   dotSize?: number,
 *   dotSpacing?: number,
 *   orbitSpeed?: number,
 *   impactRadius?: number,
 *   scaleOnHover?: number,
 *   enableRevolve?: boolean,
 *   restAlpha?: number,
 *   followSpeed?: number,
 *   background?: string,
 *   className?: string,
 *   style?: import("react").CSSProperties,
 * }} props
 */
export function OrbitingDotGrid({
  dotColor = "#ffffff",
  dotSize = 2,
  dotSpacing = 12,
  orbitSpeed = 1.5,
  impactRadius = 180,
  scaleOnHover = 1.8,
  enableRevolve = true,
  restAlpha = 0.1,
  followSpeed = 4.5,
  background = "#0b0b0c",
  className = "",
  style,
}) {
  const rootRef = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const instance = createOrbitingDotGrid(root, {
      dotColor,
      dotSize,
      dotSpacing,
      orbitSpeed,
      impactRadius,
      scaleOnHover,
      enableRevolve,
      restAlpha,
      followSpeed,
      background,
    });

    return () => instance.destroy();
  }, [
    dotColor,
    dotSize,
    dotSpacing,
    orbitSpeed,
    impactRadius,
    scaleOnHover,
    enableRevolve,
    restAlpha,
    followSpeed,
    background,
  ]);

  return (
    <div
      ref={rootRef}
      className={`ab-orbiting-dot-grid ${className}`.trim()}
      style={style}
      data-animatebox="orbiting-dot-grid"
      data-ab-brand="AnimateBox.dev"
      aria-hidden="true"
    />
  );
}

export default OrbitingDotGrid;

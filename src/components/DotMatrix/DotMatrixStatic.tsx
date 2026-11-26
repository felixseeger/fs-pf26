"use client";
import React, { useEffect, useState } from "react";
import { useTheme } from "next-themes";

interface DotMatrixStaticProps {
  color?: string;
  colorLight?: string;
  dotSize?: number;
  spacing?: number;
  opacity?: number;
  opacityLight?: number;
  className?: string;
}

/**
 * Static (CSS-only, no canvas/WebGL) version of DotMatrix.
 * Renders an SVG pattern that covers the parent element.
 * Supports light/dark mode with theme-aware colors.
 */
const DotMatrixStatic = ({
  color = "#61dafb",
  colorLight = "#3b82f6",
  dotSize = 2,
  spacing = 20,
  opacity = 0.35,
  opacityLight = 0.2,
  className = "",
}: DotMatrixStaticProps) => {
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Use theme-aware color and opacity
  const effectiveColor = mounted && theme === 'light' ? colorLight : color;
  const effectiveOpacity = mounted && theme === 'light' ? opacityLight : opacity;
  const patternId = `dot-pattern-static`;
  const gap = spacing;

  return (
    <svg
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern
          id={patternId}
          x="0"
          y="0"
          width={gap}
          height={gap}
          patternUnits="userSpaceOnUse"
        >
          <circle
            cx={gap / 2}
            cy={gap / 2}
            r={dotSize / 2}
            fill={effectiveColor}
            opacity={effectiveOpacity}
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
    </svg>
  );
};

export default DotMatrixStatic;

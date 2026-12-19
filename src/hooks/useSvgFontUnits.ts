import { RefObject, useCallback, useLayoutEffect, useState } from "react";
import { svgFontUnits, svgScale } from "@/lib/svgText";

/**
 * Tracks an SVG element's rendered dimensions relative to its viewBox and returns
 * a memoized converter from target CSS px to viewBox fontSize units.
 */
export function useSvgFontUnits(
  ref: RefObject<SVGSVGElement>,
  vbW: number,
  vbH: number,
): (px: number) => number {
  const [scale, setScale] = useState<number>(1);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const next = svgScale(rect.width, rect.height, vbW, vbH);
      setScale((prev) => (Math.abs(prev - next) < 0.001 ? prev : next));
    };

    measure();

    if (typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      measure();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, vbW, vbH]);

  return useCallback((px: number) => svgFontUnits(px, scale), [scale]);
}

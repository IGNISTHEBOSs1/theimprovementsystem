export const MIN_SVG_SCALE = 0.3;

/**
 * Computes the effective SVG viewBox-to-CSS pixel scale factor.
 * Returns 1 when renderedWidth or vbW is not positive.
 * Uses width only if renderedHeight or vbH is unknown / non-positive.
 */
export function svgScale(
  renderedWidth: number,
  renderedHeight: number | undefined | null,
  vbW: number,
  vbH: number,
): number {
  if (!Number.isFinite(renderedWidth) || renderedWidth <= 0 || !Number.isFinite(vbW) || vbW <= 0) {
    return 1;
  }
  const scaleX = renderedWidth / vbW;
  if (
    renderedHeight === undefined ||
    renderedHeight === null ||
    !Number.isFinite(renderedHeight) ||
    renderedHeight <= 0 ||
    !Number.isFinite(vbH) ||
    vbH <= 0
  ) {
    return scaleX;
  }
  const scaleY = renderedHeight / vbH;
  return Math.min(scaleX, scaleY);
}

/**
 * Converts a target CSS pixel font size into SVG viewBox units so text never
 * shrinks below readable size on narrow mobile viewports.
 */
export function svgFontUnits(px: number, scale: number): number {
  const clampedScale = Math.min(1, Math.max(scale, MIN_SVG_SCALE));
  return Math.round((px / clampedScale) * 10) / 10;
}

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MIN_SVG_SCALE, svgFontUnits, svgScale } from "../svgText.ts";

describe("svgText scaling helpers", () => {
  it("renders a 12px label at >= 11.9px in a 760x320 viewBox at 295px wide", () => {
    const scale = svgScale(295, undefined, 760, 320);
    const units = svgFontUnits(12, scale);
    const renderedPx = units * scale;
    assert.ok(renderedPx >= 11.9, `expected renderedPx >= 11.9, got ${renderedPx}`);
  });

  it("keeps 12 units when scale >= 1", () => {
    assert.equal(svgFontUnits(12, 1), 12);
    assert.equal(svgFontUnits(12, 1.5), 12);
  });

  it("uses the smaller axis scale when both width and height are known", () => {
    // 760/760 = 1.0 on X, 160/320 = 0.5 on Y -> smaller axis (0.5) wins
    assert.equal(svgScale(760, 160, 760, 320), 0.5);
    // 380/760 = 0.5 on X, 320/320 = 1.0 on Y -> smaller axis (0.5) wins
    assert.equal(svgScale(380, 320, 760, 320), 0.5);
  });

  it("returns scale 1 for unmeasured charts and respects MIN_SVG_SCALE floor", () => {
    assert.equal(svgScale(0, 0, 760, 320), 1);
    assert.equal(svgScale(-10, 100, 760, 320), 1);
    assert.equal(svgScale(300, 150, 0, 320), 1);
    assert.equal(svgFontUnits(12, 0.1), Math.round((12 / MIN_SVG_SCALE) * 10) / 10);
  });
});

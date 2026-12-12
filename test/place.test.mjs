import assert from "node:assert/strict";
import test from "node:test";
import { intersects, padRect, placePopup, unionRects } from "../src/lib/place.js";

const margin = 8;
const gap = 8;

function clearOf(result, zone) {
  assert.equal(intersects(result, zone), false, `${result.placement} intersects the keep-clear rect`);
}

function inside(result, viewport) {
  assert.ok(result.left >= margin - 0.5, `left ${result.left}`);
  assert.ok(result.top >= margin - 0.5, `top ${result.top}`);
  assert.ok(result.right <= viewport.width - margin + 0.5, `right ${result.right}`);
  assert.ok(result.bottom <= viewport.height - margin + 0.5, `bottom ${result.bottom}`);
}

test("places the popup below a character in the middle of the page", () => {
  const viewport = { width: 1000, height: 800 };
  const keepClear = { left: 200, top: 120, right: 280, bottom: 160 };
  const popup = { width: 380, height: 140 };
  const placed = placePopup({ keepClear, popup, viewport, margin, gap });
  assert.equal(placed.placement, "below");
  assert.equal(placed.top, keepClear.bottom + gap);
  assert.equal(placed.width, 380);
  clearOf(placed, keepClear);
  inside(placed, viewport);
});

test("stays below a character at the top of the page", () => {
  const viewport = { width: 900, height: 700 };
  const keepClear = { left: 40, top: 0, right: 90, bottom: 28 };
  const popup = { width: 320, height: 120 };
  const placed = placePopup({ keepClear, popup, viewport, margin, gap });
  assert.equal(placed.placement, "below");
  assert.ok(placed.top >= keepClear.bottom);
  clearOf(placed, keepClear);
  inside(placed, viewport);
});

test("moves above when the bottom of the page has no room even after widening", () => {
  const viewport = { width: 900, height: 500 };
  const keepClear = { left: 120, top: 420, right: 180, bottom: 470 };
  const popup = { width: 360, height: 160 };
  const placed = placePopup({
    keepClear,
    popup,
    viewport,
    margin,
    gap,
    heightAtWidth: () => 160,
  });
  assert.equal(placed.placement, "above");
  assert.ok(placed.bottom <= keepClear.top);
  clearOf(placed, keepClear);
  inside(placed, viewport);
});

test("widens the popup so a shorter card still fits below", () => {
  const viewport = { width: 900, height: 420 };
  const keepClear = { left: 80, top: 300, right: 140, bottom: 340 };
  const popup = { width: 380, height: 180 };
  const spaceBelow = viewport.height - margin - (keepClear.bottom + gap);
  assert.ok(popup.height > spaceBelow);
  const heightAtWidth = (width) => (width >= 560 ? 48 : 180);
  const placed = placePopup({ keepClear, popup, viewport, margin, gap, heightAtWidth });
  assert.equal(placed.placement, "below");
  assert.ok(placed.width > popup.width, `width ${placed.width} should exceed ${popup.width}`);
  assert.ok(placed.width <= viewport.width - margin * 2);
  assert.ok(placed.height <= spaceBelow);
  assert.equal(placed.top, keepClear.bottom + gap);
  clearOf(placed, keepClear);
  inside(placed, viewport);
});

test("does not widen past the viewport when a little extra width is enough", () => {
  const viewport = { width: 1000, height: 400 };
  const keepClear = { left: 40, top: 280, right: 100, bottom: 320 };
  const popup = { width: 300, height: 200 };
  const heightAtWidth = (width) => (width >= 420 ? 40 : 200);
  const placed = placePopup({ keepClear, popup, viewport, margin, gap, heightAtWidth });
  assert.equal(placed.placement, "below");
  assert.ok(placed.width >= 420);
  assert.ok(placed.width < viewport.width - margin * 2);
  clearOf(placed, keepClear);
});

test("clamps a left-edge character without covering it", () => {
  const viewport = { width: 800, height: 600 };
  const keepClear = { left: 0, top: 80, right: 36, bottom: 120 };
  const popup = { width: 300, height: 100 };
  const placed = placePopup({ keepClear, popup, viewport, margin, gap });
  assert.equal(placed.placement, "below");
  assert.equal(placed.left, margin);
  clearOf(placed, keepClear);
  inside(placed, viewport);
});

test("clamps a right-edge character without covering it", () => {
  const viewport = { width: 800, height: 600 };
  const keepClear = { left: 760, top: 90, right: 800, bottom: 130 };
  const popup = { width: 300, height: 110 };
  const placed = placePopup({ keepClear, popup, viewport, margin, gap });
  assert.equal(placed.placement, "below");
  assert.equal(placed.right, viewport.width - margin);
  clearOf(placed, keepClear);
  inside(placed, viewport);
});

test("narrows to a narrow viewport and still stays clear", () => {
  const viewport = { width: 220, height: 700 };
  const keepClear = { left: 20, top: 40, right: 60, bottom: 80 };
  const popup = { width: 380, height: 90 };
  const placed = placePopup({
    keepClear,
    popup,
    viewport,
    margin,
    gap,
    heightAtWidth: (width) => (width < 380 ? 150 : 90),
  });
  assert.equal(placed.placement, "below");
  assert.ok(placed.width <= viewport.width - margin * 2);
  assert.equal(placed.height, 150);
  clearOf(placed, keepClear);
  inside(placed, viewport);
});

test("vertical text falls back to the right when below cannot fit", () => {
  const viewport = { width: 1000, height: 280 };
  const keepClear = { left: 80, top: 180, right: 140, bottom: 240 };
  const popup = { width: 200, height: 100 };
  const placed = placePopup({
    keepClear,
    popup,
    viewport,
    margin,
    gap,
    writingMode: "vertical-rl",
    heightAtWidth: () => 100,
  });
  assert.equal(placed.placement, "right");
  assert.ok(placed.left >= keepClear.right);
  clearOf(placed, keepClear);
  inside(placed, viewport);
});

test("horizontal text prefers above the sides when below cannot fit", () => {
  const viewport = { width: 1000, height: 280 };
  const keepClear = { left: 80, top: 180, right: 140, bottom: 240 };
  const popup = { width: 200, height: 100 };
  const placed = placePopup({
    keepClear,
    popup,
    viewport,
    margin,
    gap,
    writingMode: "horizontal-tb",
    heightAtWidth: () => 100,
  });
  assert.equal(placed.placement, "above");
  clearOf(placed, keepClear);
  inside(placed, viewport);
});

test("a keep-clear union covers the hovered character and both neighbors", () => {
  const hovered = { left: 40, top: 20, right: 60, bottom: 48 };
  const previous = { left: 18, top: 20, right: 40, bottom: 48 };
  const next = { left: 60, top: 20, right: 84, bottom: 48 };
  const zone = padRect(unionRects([hovered, previous, next]), 4);
  assert.ok(zone.left <= previous.left - 4);
  assert.ok(zone.right >= next.right + 4);
  assert.ok(zone.top <= hovered.top - 4);
  assert.ok(zone.bottom >= hovered.bottom + 4);
  const placed = placePopup({
    keepClear: zone,
    popup: { width: 240, height: 80 },
    viewport: { width: 800, height: 600 },
  });
  clearOf(placed, zone);
  clearOf(placed, hovered);
  clearOf(placed, previous);
  clearOf(placed, next);
});

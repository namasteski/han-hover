// Place the hover card so it does not cover a keep-clear rectangle.
// Coordinates are viewport pixels. Rects may be {left, top, width, height}
// or {left, top, right, bottom}.

export function normalizeRect(rect) {
  const left = Number.isFinite(rect.left) ? rect.left : rect.x || 0;
  const top = Number.isFinite(rect.top) ? rect.top : rect.y || 0;
  const width = Number.isFinite(rect.width) ? rect.width : (rect.right ?? left) - left;
  const height = Number.isFinite(rect.height) ? rect.height : (rect.bottom ?? top) - top;
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  };
}

export function unionRects(rects) {
  const boxes = rects.filter(Boolean).map(normalizeRect).filter((box) => box.width > 0 || box.height > 0);
  if (!boxes.length) return normalizeRect({ left: 0, top: 0, width: 0, height: 0 });
  const left = Math.min(...boxes.map((box) => box.left));
  const top = Math.min(...boxes.map((box) => box.top));
  const right = Math.max(...boxes.map((box) => box.right));
  const bottom = Math.max(...boxes.map((box) => box.bottom));
  return normalizeRect({ left, top, right, bottom });
}

export function padRect(rect, padding) {
  const box = normalizeRect(rect);
  return normalizeRect({
    left: box.left - padding,
    top: box.top - padding,
    right: box.right + padding,
    bottom: box.bottom + padding,
  });
}

export function intersects(a, b) {
  const first = normalizeRect(a);
  const second = normalizeRect(b);
  return (
    first.left < second.right - 0.01 &&
    first.right > second.left + 0.01 &&
    first.top < second.bottom - 0.01 &&
    first.bottom > second.top + 0.01
  );
}

function isVertical(writingMode) {
  return typeof writingMode === "string" && (writingMode.startsWith("vertical") || writingMode.startsWith("sideways"));
}

function rect(left, top, width, height, placement) {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    placement,
  };
}

/**
 * Choose a popup rectangle.
 * Below the keep-clear rect is preferred. If the natural size does not fit
 * there, the popup may grow up to the viewport width (minus margins) when
 * `heightAtWidth` reports a shorter card. Above and the sides are used only
 * after that still does not fit. The result does not intersect `keepClear`.
 */
export function placePopup({
  keepClear,
  popup,
  viewport,
  margin = 8,
  gap = 8,
  writingMode = "horizontal-tb",
  heightAtWidth,
}) {
  const zone = normalizeRect(keepClear);
  const viewW = viewport.width;
  const viewH = viewport.height;
  const maxWidth = Math.max(1, viewW - margin * 2);
  const naturalWidth = Math.max(1, popup.width || 1);
  const normalWidth = Math.min(naturalWidth, maxWidth);
  const heightCache = new Map();

  function heightFor(width) {
    const rounded = Math.max(1, Math.min(maxWidth, Math.round(width)));
    if (Math.abs(rounded - Math.round(naturalWidth)) < 1 || typeof heightAtWidth !== "function") {
      return Math.max(1, popup.height || 1);
    }
    if (heightCache.has(rounded)) return heightCache.get(rounded);
    const height = Math.max(1, heightAtWidth(rounded));
    heightCache.set(rounded, height);
    return height;
  }

  function anchor(side, width, height) {
    const clampedLeft = clamp(zone.left, margin, viewW - margin - width);
    const clampedTop = clamp(zone.top, margin, viewH - margin - height);
    if (side === "below") return rect(clampedLeft, zone.bottom + gap, width, height, side);
    if (side === "above") return rect(clampedLeft, zone.top - gap - height, width, height, side);
    if (side === "right") return rect(zone.right + gap, clampedTop, width, height, side);
    return rect(zone.left - gap - width, clampedTop, width, height, side);
  }

  function snap(box) {
    let left = Math.round(box.left);
    let top = Math.round(box.top);
    const width = Math.max(1, Math.round(box.width));
    const height = Math.max(1, Math.round(box.height));
    if (box.placement === "below") top = Math.max(top, Math.ceil(zone.bottom + gap));
    if (box.placement === "above") top = Math.min(top, Math.floor(zone.top - gap - height));
    if (box.placement === "right") left = Math.max(left, Math.ceil(zone.right + gap));
    if (box.placement === "left") left = Math.min(left, Math.floor(zone.left - gap - width));
    return rect(left, top, width, height, box.placement);
  }

  function fits(box) {
    return (
      box.left >= margin - 0.01 &&
      box.top >= margin - 0.01 &&
      box.right <= viewW - margin + 0.01 &&
      box.bottom <= viewH - margin + 0.01 &&
      !intersects(box, zone)
    );
  }

  function visibleArea(box) {
    const left = Math.max(box.left, margin);
    const top = Math.max(box.top, margin);
    const right = Math.min(box.right, viewW - margin);
    const bottom = Math.min(box.bottom, viewH - margin);
    return Math.max(0, right - left) * Math.max(0, bottom - top);
  }

  const spaceBelow = viewH - margin - (zone.bottom + gap);
  const normalHeight = heightFor(normalWidth);
  if (normalHeight <= spaceBelow) {
    const placed = snap(anchor("below", normalWidth, normalHeight));
    if (fits(placed)) return placed;
  }

  if (typeof heightAtWidth === "function" && maxWidth > normalWidth + 1 && spaceBelow > 0) {
    const shortest = heightFor(maxWidth);
    if (shortest <= spaceBelow) {
      let lo = normalWidth;
      let hi = maxWidth;
      for (let step = 0; step < 16; step += 1) {
        const mid = (lo + hi) / 2;
        if (heightFor(mid) <= spaceBelow) hi = mid;
        else lo = mid;
      }
      let width = Math.min(maxWidth, Math.max(normalWidth + 1, Math.ceil(hi)));
      let height = heightFor(width);
      if (height > spaceBelow) {
        width = maxWidth;
        height = heightFor(maxWidth);
      }
      const placed = snap(anchor("below", width, height));
      if (fits(placed)) return placed;
    }
  }

  const order = isVertical(writingMode) ? ["right", "left", "above"] : ["above", "right", "left"];
  const fallbackWidth = normalWidth;
  const fallbackHeight = heightFor(fallbackWidth);
  const fallbacks = order.map((side) => snap(anchor(side, fallbackWidth, fallbackHeight)));
  for (const candidate of fallbacks) {
    if (fits(candidate)) return candidate;
  }

  const overflow = ["below", "above", "right", "left"].map((side) => snap(anchor(side, fallbackWidth, fallbackHeight)));
  overflow.sort((a, b) => visibleArea(b) - visibleArea(a));
  const safe = overflow.find((candidate) => !intersects(candidate, zone));
  return safe || overflow[0];
}

function clamp(value, min, max) {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

import { isCJKIdeograph, isIgnorableCodePoint } from "./cjk.js";
import { padRect, unionRects } from "./place.js";

const SKIP_TAGS = new Set([
  "RT", "RP", "RTC", "SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT",
  "SELECT", "OPTION", "BUTTON", "SVG", "CANVAS", "VIDEO", "AUDIO", "IFRAME",
]);
const BLOCK = Symbol("block");

function skipElement(el) {
  return !el || el.nodeType !== 1 || el.id === "han-hover-root" || el.id === "han-hover-notice" || SKIP_TAGS.has(el.tagName);
}

export function insideSkip(node) {
  let el = node.parentElement;
  while (el) {
    if (SKIP_TAGS.has(el.tagName)) return true;
    el = el.parentElement;
  }
  return false;
}

function viewOf(node) {
  return node?.ownerDocument?.defaultView || globalThis;
}

function styleOf(element) {
  const view = viewOf(element);
  return view.getComputedStyle ? view.getComputedStyle(element) : getComputedStyle(element);
}

function isBlockElement(element) {
  if (!element || element.nodeType !== 1) return false;
  if (element.tagName === "BR" || element.tagName === "HR") return true;
  const display = styleOf(element).display || "";
  if (
    !display ||
    display === "inline" ||
    display === "contents" ||
    display === "ruby" ||
    display.startsWith("inline") ||
    display.startsWith("ruby")
  ) {
    return false;
  }
  return true;
}

export function hitTest(x, y, doc = document) {
  const host = doc.getElementById("han-hover-root");
  const stack = doc.elementsFromPoint(x, y);
  if (host && stack.includes(host)) return null;
  const range = doc.caretRangeFromPoint?.(x, y);
  if (!range) return null;
  if (range.startContainer.nodeType === 3) {
    return chooseCodePoint(range.startContainer, range.startOffset, x, y);
  }
  if (range.startContainer.nodeType === 1) {
    const element = range.startContainer;
    const next = element.childNodes[range.startOffset] || null;
    const prev = range.startOffset > 0 ? element.childNodes[range.startOffset - 1] : null;
    const nodes = [firstText(next, 1), firstText(prev, -1)].filter((node) => node && node !== BLOCK);
    for (const node of nodes) {
      const offset = node === firstText(next, 1) ? 0 : node.textContent.length;
      const hit = chooseCodePoint(node, offset, x, y);
      if (hit) return hit;
    }
  }
  return null;
}

function chooseCodePoint(textNode, unitOffset, x, y) {
  const text = textNode.textContent || "";
  const options = [];
  const left = previousCodePoint(text, unitOffset);
  const right = codePointAt(text, unitOffset);
  if (left) options.push(left);
  if (right) options.push(right);
  let best = null;
  let bestDistance = Infinity;
  let bestInside = false;
  for (const option of options) {
    let chosen = option;
    if (isIgnorableCodePoint(option.cp)) {
      const previous = previousCodePoint(text, option.start);
      if (!previous) continue;
      chosen = previous;
    }
    const rect = clientRect(textNode, chosen.start, chosen.end);
    if (!rect || rect.width < 0 || rect.height < 0) continue;
    if (rect.width === 0 && rect.height === 0) continue;
    const inside = x >= rect.left - 1 && x <= rect.right + 1 && y >= rect.top - 2 && y <= rect.bottom + 2;
    const distance = Math.abs(x - (rect.left + rect.width / 2)) + Math.abs(y - (rect.top + rect.height / 2));
    if (inside && (!bestInside || distance < bestDistance)) {
      best = { node: textNode, ...chosen, rect };
      bestDistance = distance;
      bestInside = true;
    } else if (!bestInside && distance < bestDistance) {
      best = { node: textNode, ...chosen, rect };
      bestDistance = distance;
    }
  }
  return bestInside || (best && bestDistance < 24) ? best : null;
}

function codePointAt(text, unit) {
  if (unit < 0 || unit >= text.length) return null;
  let start = unit;
  if (isLow(text.charCodeAt(start)) && start > 0) start -= 1;
  const cp = text.codePointAt(start);
  if (cp == null) return null;
  const length = cp > 0xffff ? 2 : 1;
  return { start, end: start + length, cp };
}

function previousCodePoint(text, unit) {
  if (unit <= 0) return null;
  return codePointAt(text, unit - 1);
}

function isLow(code) {
  return code >= 0xdc00 && code <= 0xdfff;
}

export function clientRect(node, start, end) {
  try {
    const doc = node?.ownerDocument || document;
    const range = doc.createRange();
    range.setStart(node, start);
    range.setEnd(node, end);
    const rect = range.getBoundingClientRect();
    range.detach?.();
    return rect;
  } catch {
    return null;
  }
}

export function writingModeOf(node) {
  const element = node?.parentElement;
  if (!element) return "horizontal-tb";
  return styleOf(element).writingMode || "horizontal-tb";
}

export function keepClearFor(hit) {
  const rects = [hit.rect];
  const previous = neighborGlyphRect(hit, -1);
  const next = neighborGlyphRect(hit, 1);
  if (previous && (previous.width > 0 || previous.height > 0)) rects.push(previous);
  if (next && (next.width > 0 || next.height > 0)) rects.push(next);
  return padRect(unionRects(rects), 4);
}

function neighborGlyphRect(hit, dir) {
  let node = hit.node;
  let text = node.textContent || "";
  let unit = dir < 0 ? hit.start : hit.end;
  if (dir < 0) {
    if (unit <= 0) {
      node = adjacentText(node, -1);
      if (!node || node.nodeType !== 3) return null;
      text = node.textContent || "";
      unit = text.length;
    }
    const previous = previousCodePoint(text, unit);
    if (!previous) return null;
    return clientRect(node, previous.start, previous.end);
  }
  if (unit >= text.length) {
    node = adjacentText(node, 1);
    if (!node || node.nodeType !== 3) return null;
    text = node.textContent || "";
    unit = 0;
  }
  const next = codePointAt(text, unit);
  if (!next) return null;
  return clientRect(node, next.start, next.end);
}

export function collectWindow(hit, maxLen) {
  const before = [];
  gatherCJK(hit.node, hit.start, -1, Math.max(0, maxLen - 1), before);
  const after = [];
  gatherCJK(hit.node, hit.end, 1, Math.max(0, maxLen - 1), after);
  const chars = [...before.reverse(), String.fromCodePoint(hit.cp), ...after];
  return { text: chars.join(""), index: before.length };
}

export function collectNearby(hit, radius) {
  const before = [];
  gatherRaw(hit.node, hit.start, -1, radius, before);
  const after = [];
  gatherRaw(hit.node, hit.end, 1, radius, after);
  return `${before.reverse().join("")}${String.fromCodePoint(hit.cp)}${after.join("")}`;
}

function gatherCJK(node, unitPos, dir, limit, out) {
  let current = node;
  let pos = unitPos;
  while (current && out.length < limit) {
    if (current.nodeType === 3) {
      const text = current.textContent || "";
      if (dir < 0) {
        while (out.length < limit && pos > 0) {
          const prev = previousCodePoint(text, pos);
          if (!prev) break;
          if (isIgnorableCodePoint(prev.cp)) {
            pos = prev.start;
            continue;
          }
          if (!isCJKIdeograph(prev.cp)) return;
          out.push(String.fromCodePoint(prev.cp));
          pos = prev.start;
        }
      } else {
        while (out.length < limit && pos < text.length) {
          const next = codePointAt(text, pos);
          if (!next) break;
          if (isIgnorableCodePoint(next.cp)) {
            pos = next.end;
            continue;
          }
          if (!isCJKIdeograph(next.cp)) return;
          out.push(String.fromCodePoint(next.cp));
          pos = next.end;
        }
      }
    }
    const nextNode = adjacentText(current, dir);
    if (!nextNode) return;
    current = nextNode;
    pos = dir < 0 ? (current.textContent || "").length : 0;
  }
}

function gatherRaw(node, unitPos, dir, limit, out) {
  let current = node;
  let pos = unitPos;
  while (current && out.length < limit) {
    if (current.nodeType === 3) {
      const text = current.textContent || "";
      if (dir < 0) {
        while (out.length < limit && pos > 0) {
          const prev = previousCodePoint(text, pos);
          if (!prev) break;
          if (!isIgnorableCodePoint(prev.cp)) out.push(String.fromCodePoint(prev.cp));
          pos = prev.start;
        }
      } else {
        while (out.length < limit && pos < text.length) {
          const next = codePointAt(text, pos);
          if (!next) break;
          if (!isIgnorableCodePoint(next.cp)) out.push(String.fromCodePoint(next.cp));
          pos = next.end;
        }
      }
    }
    const nextNode = adjacentText(current, dir);
    if (!nextNode) return;
    current = nextNode;
    pos = dir < 0 ? (current.textContent || "").length : 0;
  }
}

function adjacentText(start, dir) {
  let node = start;
  const root = (start.ownerDocument || document).documentElement;
  while (node && node !== root) {
    let sibling = dir > 0 ? node.nextSibling : node.previousSibling;
    while (sibling) {
      const found = firstText(sibling, dir);
      if (found === BLOCK) return null;
      if (found) return found;
      sibling = dir > 0 ? sibling.nextSibling : sibling.previousSibling;
    }
    node = node.parentNode;
  }
  return null;
}

function firstText(node, dir) {
  if (!node) return null;
  if (node.nodeType === 3) return node.textContent?.length ? node : null;
  if (node.nodeType !== 1) return null;
  if (skipElement(node)) return null;
  if (isBlockElement(node)) return BLOCK;
  const kids = [...node.childNodes];
  if (dir < 0) kids.reverse();
  for (const kid of kids) {
    const found = firstText(kid, dir);
    if (found === BLOCK) return BLOCK;
    if (found) return found;
  }
  return null;
}

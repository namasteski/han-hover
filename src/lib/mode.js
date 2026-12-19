// Classical is the default: Han Hover is built for older texts such as the
// Tao Te Ching. Modern keeps the ordinary dictionary order, including slang.

export const DEFAULT_MODE = "classical";

export function normalizeMode(mode) {
  return mode === "modern" ? "modern" : "classical";
}

export function nextMode(mode) {
  return normalizeMode(mode) === "classical" ? "modern" : "classical";
}

export function modeLabel(mode) {
  return normalizeMode(mode) === "modern" ? "Modern Chinese" : "Classical Chinese";
}

export function modeNotice(mode) {
  return normalizeMode(mode) === "modern" ? "Modern Chinese" : "Classical Chinese";
}

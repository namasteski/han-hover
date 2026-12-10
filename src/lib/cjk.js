/**
 * CJK ideograph blocks in Unicode 18.0.0 (Blocks.txt).
 * Ranges are inclusive. Not every code point inside a range is assigned.
 */
export const CJK_BLOCKS = [
  [0x3400, 0x4dbf, "CJK Unified Ideographs Extension A"],
  [0x4e00, 0x9fff, "CJK Unified Ideographs"],
  [0xf900, 0xfaff, "CJK Compatibility Ideographs"],
  [0x20000, 0x2a6df, "CJK Unified Ideographs Extension B"],
  [0x2a700, 0x2b73f, "CJK Unified Ideographs Extension C"],
  [0x2b740, 0x2b81f, "CJK Unified Ideographs Extension D"],
  [0x2b820, 0x2ceaf, "CJK Unified Ideographs Extension E"],
  [0x2ceb0, 0x2ebef, "CJK Unified Ideographs Extension F"],
  [0x2ebf0, 0x2ee5f, "CJK Unified Ideographs Extension I"],
  [0x2f800, 0x2fa1f, "CJK Compatibility Ideographs Supplement"],
  [0x30000, 0x3134f, "CJK Unified Ideographs Extension G"],
  [0x31350, 0x323af, "CJK Unified Ideographs Extension H"],
  [0x323b0, 0x3347f, "CJK Unified Ideographs Extension J"],
];

export function blockName(codePoint) {
  for (const [start, end, name] of CJK_BLOCKS) {
    if (codePoint >= start && codePoint <= end) return name;
  }
  return "";
}

export function isCJKIdeograph(codePoint) {
  return blockName(codePoint) !== "";
}

export function hexUpper(codePoint) {
  return codePoint.toString(16).toUpperCase().padStart(4, "0");
}

export function isIgnorableCodePoint(codePoint) {
  return (
    (codePoint >= 0xfe00 && codePoint <= 0xfe0f) ||
    (codePoint >= 0xe0100 && codePoint <= 0xe01ef) ||
    codePoint === 0x200c ||
    codePoint === 0x200d ||
    codePoint === 0x2060 ||
    codePoint === 0xfeff
  );
}

/** Little-endian base64 uint32 array, used for the ideograph list. */
export function decodeU32(base64) {
  const bytes = base64ToBytes(base64);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Uint32Array(bytes.byteLength / 4);
  for (let i = 0; i < out.length; i++) out[i] = view.getUint32(i * 4, true);
  return out;
}

function base64ToBytes(base64) {
  if (typeof Buffer !== "undefined") {
    const buf = Buffer.from(base64, "base64");
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function findSorted(sorted, codePoint) {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sorted[mid] < codePoint) lo = mid + 1;
    else hi = mid;
  }
  if (lo < sorted.length && sorted[lo] === codePoint) return lo;
  return -1;
}

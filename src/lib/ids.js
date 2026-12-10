/** Ideographic Description Sequence parser. Operators follow Unicode, plus BabelStone's ㇯ subtraction. */

const BINARY = new Set(["⿰", "⿱", "⿴", "⿵", "⿶", "⿷", "⿸", "⿹", "⿺", "⿻", "⿼", "⿽", "㇯"]);
const TERNARY = new Set(["⿲", "⿳"]);
const UNARY = new Set(["⿾", "⿿"]);

export function expandComponents(sequence, components, depth = 0) {
  if (!sequence || depth > 6 || !components) return sequence || "";
  return sequence.replace(/\{(\d+)\}/g, (whole, num) => {
    const replacement = components[num];
    if (!replacement) return whole;
    return expandComponents(replacement, components, depth + 1);
  });
}

export function parseIDS(sequence) {
  const chars = Array.from(sequence || "");
  let index = 0;

  function parse() {
    if (index >= chars.length) return null;
    const ch = chars[index++];
    if (ch === "〾") return parse();
    if (ch === "{") {
      let number = "";
      while (index < chars.length && chars[index] !== "}") number += chars[index++];
      if (chars[index] === "}") index++;
      return { leaf: `{${number}}` };
    }
    if (BINARY.has(ch)) return { op: ch, kids: [parse(), parse()] };
    if (TERNARY.has(ch)) return { op: ch, kids: [parse(), parse(), parse()] };
    if (UNARY.has(ch)) return { op: ch, kids: [parse()] };
    return { leaf: ch };
  }

  const tree = parse();
  if (!tree) return null;
  return tree;
}

export function collectLeaves(tree, into = []) {
  if (!tree) return into;
  if (tree.leaf) {
    into.push(tree.leaf);
    return into;
  }
  for (const kid of tree.kids || []) collectLeaves(kid, into);
  return into;
}

/**
 * @returns {{sequence: string, approximate: boolean, parts: string[]} | null}
 */
export function describeIDS(stored, components) {
  if (!stored) return null;
  const approximate = stored.startsWith("~");
  const raw = approximate ? stored.slice(1) : stored;
  const expanded = expandComponents(raw, components);
  const tree = parseIDS(expanded);
  const parts = tree ? collectLeaves(tree).filter((part) => part && part !== "？") : [];
  return {
    sequence: expanded || raw,
    approximate,
    parts: parts.length ? parts : Array.from(raw).filter((ch) => !BINARY.has(ch) && !TERNARY.has(ch) && !UNARY.has(ch) && ch !== "〾"),
  };
}

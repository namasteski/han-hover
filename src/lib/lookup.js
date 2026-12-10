import { blockName, decodeU32, findSorted, hexUpper } from "./cjk.js";
import { describeIDS } from "./ids.js";
import { convertPinyin, formatGloss } from "./pinyin.js";
import { formatRadicalStroke } from "./radicals.js";

const RELATION = {
  compat: "Standard form",
  trad: "Traditional form",
  simp: "Simplified form",
  z: "Z-variant (same meaning)",
  sem: "Semantic variant",
  jold: "Historical Japanese form",
  jnew: "Modern Japanese form",
  ssem: "Specialized semantic variant",
  spoof: "Lookalike form",
};

const MEANING_ORDER = ["compat", "trad", "simp", "z", "sem", "jold", "jnew", "ssem", "spoof"];

export function prepare(raw) {
  if (!raw || raw.ideographs instanceof Uint32Array) return raw;
  raw.ideographs = decodeU32(raw.ideographs);
  return raw;
}

function asList(value) {
  if (value == null) return null;
  return Array.isArray(value) ? value : [value];
}

function entryViews(dict, indexes) {
  const views = [];
  for (const index of indexes) {
    const entry = dict.entries[index];
    if (!entry) continue;
    views.push({
      pinyin: convertPinyin(entry[0]),
      gloss: formatGloss(entry[1]),
      trad: entry[2],
      simp: entry[3],
    });
  }
  return views;
}

function unihanRecord(dict, codePoint) {
  return dict.u[hexUpper(codePoint)] || null;
}

function cedictOfChar(dict, ch) {
  const hits = asList(dict.idx[ch]);
  if (!hits) return [];
  return entryViews(dict, hits);
}

function firstGloss(views) {
  if (!views.length) return "";
  return views[0].gloss.split(" / ")[0] || views[0].gloss;
}

function ownEnglish(dict, codePoint) {
  const ch = String.fromCodePoint(codePoint);
  const cedict = cedictOfChar(dict, ch);
  if (cedict.length) return { gloss: cedict.map((item) => item.gloss).join(" · "), pinyin: cedict.map((item) => item.pinyin).filter(Boolean).join("; "), from: "cedict" };
  const record = unihanRecord(dict, codePoint);
  if (record?.d) return { gloss: record.d, pinyin: record.m || "", from: "unihan" };
  return null;
}

function resolveVariant(dict, codePoint, depth, seen) {
  if (depth > 3 || seen.has(codePoint)) return null;
  seen.add(codePoint);
  const record = unihanRecord(dict, codePoint);
  const variants = record?.v || [];
  for (const kind of MEANING_ORDER) {
    for (const pair of variants) {
      if (pair[0] !== kind) continue;
      const target = Number.parseInt(pair[1], 16);
      if (!Number.isFinite(target) || seen.has(target)) continue;
      const own = ownEnglish(dict, target);
      if (own) {
        return {
          codePoint: target,
          char: String.fromCodePoint(target),
          gloss: own.gloss,
          pinyin: own.pinyin || unihanRecord(dict, target)?.m || "",
          kind,
          spoof: kind === "spoof",
        };
      }
      const deeper = resolveVariant(dict, target, depth + 1, seen);
      if (deeper) return { ...deeper, kind: deeper.kind || kind };
    }
  }
  return null;
}

function directVariants(dict, codePoint) {
  const record = unihanRecord(dict, codePoint);
  if (!record?.v) return [];
  const lines = [];
  const seen = new Set();
  for (const kind of MEANING_ORDER) {
    for (const pair of record.v) {
      if (pair[0] !== kind) continue;
      const target = Number.parseInt(pair[1], 16);
      if (!Number.isFinite(target) || seen.has(target)) continue;
      seen.add(target);
      const own = ownEnglish(dict, target);
      const targetRecord = unihanRecord(dict, target);
      lines.push({
        relation: RELATION[kind] || "Variant",
        kind,
        char: String.fromCodePoint(target),
        pinyin: own?.pinyin || targetRecord?.m || "",
        definition: own?.gloss || "",
        spoof: kind === "spoof",
      });
    }
  }
  return lines;
}

function shortGloss(dict, part) {
  if (!part || part.length === 0) return "";
  if (part.startsWith("{")) return "unencoded component";
  const chars = Array.from(part);
  if (chars.length !== 1) return "";
  const codePoint = chars[0].codePointAt(0);
  const own = ownEnglish(dict, codePoint);
  if (!own) return "";
  const piece = own.gloss.split(" / ")[0].split(";")[0].trim();
  return piece.length > 80 ? `${piece.slice(0, 77)}…` : piece;
}

function radicalOf(dict, codePoint) {
  const index = findSorted(dict.ideographs, codePoint);
  if (index < 0) return "";
  return dict.rs[index] || "";
}

function selectNote(dict, hovered, matched, nearby) {
  const haystack = `${nearby || ""} ${matched || ""}`;
  for (const note of dict.notes || []) {
    if ((note.chars || []).some((ch) => ch === hovered || (matched && matched.includes(ch)))) return note;
    const contextHit = (note.contextChars || []).some((ch) => ch === hovered || (matched && matched.includes(ch)));
    if (contextHit && (note.phrases || []).some((phrase) => haystack.includes(phrase))) return note;
  }
  return null;
}

function longestCedict(dict, chars, index) {
  const maxLen = Math.min(dict.maxLen || 1, chars.length);
  for (let len = maxLen; len >= 1; len--) {
    const startMin = Math.max(0, index - len + 1);
    const startMax = Math.min(index, chars.length - len);
    for (let start = startMin; start <= startMax; start++) {
      const key = chars.slice(start, start + len).join("");
      const hits = asList(dict.idx[key]);
      if (hits) return { key, start, len, hits };
    }
  }
  return null;
}

/**
 * Look up the code point at `index` inside `text`.
 * `nearby` is optional raw text used only for textual-variant notes.
 */
export function lookup(dict, text, index = 0, nearby = "") {
  const chars = Array.from(text || "");
  if (!chars.length) {
    return emptyResult("Nothing under the pointer.");
  }
  if (index < 0 || index >= chars.length) index = 0;
  const hovered = chars[index];
  const codePoint = hovered.codePointAt(0);
  const word = longestCedict(dict, chars, index);
  const matched = word ? word.key : hovered;
  const single = String.fromCodePoint(codePoint);
  const record = unihanRecord(dict, codePoint);
  const cedict = word ? entryViews(dict, word.hits) : [];
  const sources = [];
  let pinyin = "";
  let unihanDefinition = "";
  let otherReadings = "";

  if (cedict.length) {
    sources.push("CC-CEDICT");
    const unique = [];
    for (const item of cedict) {
      if (item.pinyin && !unique.includes(item.pinyin)) unique.push(item.pinyin);
    }
    pinyin = unique.join("; ");
  }

  const mandarin = record?.m || "";
  if (!word || word.len === 1) {
    if (mandarin) {
      sources.push("Unihan kMandarin");
      pinyin = mergePinyin(mandarin, pinyin);
    } else if (record?.alt) {
      sources.push("Unihan reading");
      pinyin = pinyin || record.alt;
    }
    if (record?.d && !cedict.length) {
      unihanDefinition = record.d;
      sources.push("Unihan kDefinition");
    }
    if (!cedict.length && !unihanDefinition && record?.extra) otherReadings = record.extra;
  }

  let variants = !word || word.len === 1 ? directVariants(dict, codePoint) : [];
  let variantMeaning = null;
  if ((!word || word.len === 1) && !cedict.length && !unihanDefinition) {
    const resolved = resolveVariant(dict, codePoint, 0, new Set());
    if (resolved && !resolved.spoof) {
      variantMeaning = resolved;
      const label = RELATION[resolved.kind] || "Variant";
      sources.push(`Unihan variant (${label})`);
    }
  }
  if (cedict.length || unihanDefinition || variantMeaning) {
    variants = variants.filter((item) => item.kind === "compat" || item.kind === "trad" || item.kind === "simp" || item.kind === "z");
  }

  const showIds = !cedict.length && !unihanDefinition && !variantMeaning;
  let ids = null;
  if (showIds && dict.ids) {
    const stored = dict.ids[hexUpper(codePoint)];
    if (stored) {
      const described = describeIDS(stored, dict.comp || {});
      if (described && (described.parts.length > 1 || described.sequence !== single)) {
        ids = {
          sequence: described.sequence,
          approximate: described.approximate,
          parts: described.parts.map((part) => ({ char: part, gloss: shortGloss(dict, part) })),
        };
        sources.push("BabelStone IDS");
      }
    }
  }

  const radicalValue = radicalOf(dict, codePoint);
  const radicalText = formatRadicalStroke(radicalValue);

  let tier = "codepoint";
  if (radicalText) tier = "radical";
  if (ids) tier = "ids";
  if (variantMeaning) tier = "variant";
  if (unihanDefinition) tier = "unihan";
  if (cedict.length) tier = "cedict";

  const block = blockName(codePoint);
  const metaParts = [`U+${hexUpper(codePoint)}`];
  if (block) metaParts.push(block);
  if (radicalText) metaParts.push(radicalText);
  const meta = `${word && word.len > 1 ? `Hovered character ${hovered} · ` : ""}${metaParts.join(" · ")}`;

  let fallbackNote = "";
  if (!cedict.length && !unihanDefinition && !variantMeaning) {
    fallbackNote = ids
      ? "Unihan has no English definition for this character. The component breakdown is a description of its shape, not a dictionary gloss."
      : "No English definition, variant, or component breakdown is on record for this character.";
    if (radicalText) sources.push("Unihan kRSUnicode");
    if (!sources.length) sources.push(block ? "Unicode" : "code point");
  }

  const alternateForm = alternateOf(cedict, matched);
  const note = selectNote(dict, hovered, matched, nearby);
  const indexes = !cedict.length && !unihanDefinition ? record?.ix || "" : "";

  const result = {
    matched,
    matchStart: word ? word.start : index,
    matchLength: word ? word.len : 1,
    hovered,
    codePoint,
    pinyin,
    cedict,
    unihanDefinition,
    otherReadings,
    indexes,
    variants: variants.filter((item) => item.definition || item.pinyin).slice(0, 5),
    variantMeaning,
    ids,
    alternateForm,
    meta,
    fallbackNote,
    sources,
    note,
    tier,
    radical: radicalText,
  };
  result.visibleText = renderText(result);
  return result;
}

function alternateOf(cedict, matched) {
  if (!cedict.length) return "";
  const trad = cedict[0].trad;
  const simp = cedict[0].simp;
  if (!trad || !simp || trad === simp) return "";
  if (matched === trad) return `Simplified form: ${simp}`;
  if (matched === simp) return `Traditional form: ${trad}`;
  return "";
}

function mergePinyin(primary, extra) {
  const parts = [];
  for (const piece of `${primary}; ${extra}`.split(/;\s*/)) {
    const trimmed = piece.trim();
    if (trimmed && !parts.includes(trimmed)) parts.push(trimmed);
  }
  return parts.join("; ");
}

export function renderText(result) {
  if (!result) return "";
  const lines = [result.matched, result.pinyin, result.alternateForm];
  for (const item of result.cedict || []) lines.push(item.pinyin, item.gloss);
  if (result.unihanDefinition) lines.push(result.unihanDefinition);
  if (result.otherReadings) lines.push(result.otherReadings);
  if (result.indexes) lines.push(result.indexes);
  if (result.variantMeaning) {
    lines.push(
      `${RELATION[result.variantMeaning.kind] || "Variant"}: ${result.variantMeaning.char} ${result.variantMeaning.pinyin} ${result.variantMeaning.gloss}`,
    );
  }
  for (const item of result.variants || []) {
    if (result.variantMeaning && item.char === result.variantMeaning.char) continue;
    lines.push(`${item.relation}: ${item.char} ${item.pinyin} ${item.definition}`);
  }
  if (result.ids) {
    lines.push(result.ids.sequence);
    for (const part of result.ids.parts) lines.push(`${part.char} ${part.gloss || ""}`);
  }
  lines.push(result.fallbackNote, result.meta, (result.sources || []).join(", "));
  if (result.note) lines.push(result.note.title, result.note.text, result.note.source);
  return lines.filter(Boolean).join("\n");
}

function emptyResult(message) {
  return {
    matched: "",
    pinyin: "",
    cedict: [],
    unihanDefinition: "",
    variants: [],
    ids: null,
    meta: message,
    fallbackNote: message,
    sources: [],
    note: null,
    tier: "empty",
    visibleText: message,
  };
}

export function classify(result) {
  if (!result?.visibleText) return "empty";
  return result.tier || "empty";
}

/** Share of Unihan ideographs for which lookup shows a definition or a fallback. */
export function coverage(dict) {
  const buckets = {
    cedict: 0,
    unihan: 0,
    variant: 0,
    ids: 0,
    radical: 0,
    codepoint: 0,
    empty: 0,
  };
  const overlap = { cedict: 0, unihan: 0, variant: 0, ids: 0, radical: 0 };
  const total = dict.ideographs.length;
  for (let i = 0; i < total; i++) {
    const codePoint = dict.ideographs[i];
    const result = lookup(dict, String.fromCodePoint(codePoint), 0);
    const bucket = classify(result);
    buckets[bucket] = (buckets[bucket] || 0) + 1;
    if (result.cedict?.length) overlap.cedict++;
    if (result.unihanDefinition) overlap.unihan++;
    if (result.variantMeaning) overlap.variant++;
    if (result.ids) overlap.ids++;
    if (result.radical) overlap.radical++;
  }
  const shown = total - (buckets.empty || 0);
  return {
    total,
    shown,
    empty: buckets.empty || 0,
    percentShown: total ? (shown / total) * 100 : 0,
    buckets,
    overlap,
  };
}

import { blockName, decodeU32, findSorted, hexUpper } from "./cjk.js";
import {
  edgedByParticle,
  englishLeadProblem,
  isClassicalGloss,
  isModernOnlyGloss,
  pinyinIsName,
  sensesForMode,
  splitSenses,
  xrefTarget,
} from "./gloss.js";
import { normalizeMode } from "./mode.js";
import { describeIDS, plainLayout } from "./ids.js";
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

function unihanRecord(dict, codePoint) {
  return dict.u[hexUpper(codePoint)] || null;
}

function realViews(dict, key, { compounds = false, mode = "classical" } = {}) {
  const hits = asList(dict.idx[key]);
  if (!hits) return [];
  const views = [];
  for (const index of hits) {
    const entry = dict.entries[index];
    if (!entry) continue;
    const senses = sensesForMode(entry[1], mode);
    if (!senses.length) continue;
    const named = pinyinIsName(entry[0]);
    if (compounds && named) continue;
    views.push({
      pinyin: convertPinyin(entry[0]),
      gloss: formatGloss(senses.join(" / ")),
      raw: senses.join(" / "),
      named,
      trad: entry[2],
      simp: entry[3],
    });
  }
  views.sort((a, b) => Number(a.named) - Number(b.named));
  return views;
}

function cedictOfChar(dict, ch, mode = "classical") {
  return realViews(dict, ch, { mode });
}

function firstGloss(views) {
  if (!views.length) return "";
  return views[0].gloss.split(" / ")[0] || views[0].gloss;
}

function ownEnglish(dict, codePoint, mode = "classical") {
  const ch = String.fromCodePoint(codePoint);
  const cedict = cedictOfChar(dict, ch, mode);
  if (cedict.length) return { gloss: cedict.map((item) => item.gloss).join(" · "), pinyin: cedict.map((item) => item.pinyin).filter(Boolean).join("; "), from: "cedict" };
  const record = unihanRecord(dict, codePoint);
  if (record?.d) return { gloss: record.d, pinyin: record.m || "", from: "unihan" };
  const wiktionary = dict.wk?.[hexUpper(codePoint)];
  if (wiktionary) {
    const senses = sensesForMode(wiktionary, mode);
    if (senses.length) return { gloss: senses.join(" / "), pinyin: record?.m || "", from: "wiktionary" };
  }
  return null;
}

function resolveVariant(dict, codePoint, depth, seen, mode = "classical") {
  if (depth > 3 || seen.has(codePoint)) return null;
  seen.add(codePoint);
  const record = unihanRecord(dict, codePoint);
  const variants = record?.v || [];
  for (const kind of MEANING_ORDER) {
    for (const pair of variants) {
      if (pair[0] !== kind) continue;
      const target = Number.parseInt(pair[1], 16);
      if (!Number.isFinite(target) || seen.has(target)) continue;
      const own = ownEnglish(dict, target, mode);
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
      const deeper = resolveVariant(dict, target, depth + 1, seen, mode);
      if (deeper) return { ...deeper, kind: deeper.kind || kind };
    }
  }
  return null;
}

function directVariants(dict, codePoint, mode = "classical") {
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
      const own = ownEnglish(dict, target, mode);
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

function shortGloss(dict, part, mode = "classical") {
  if (!part || part.length === 0) return "";
  if (part.startsWith("{")) return "unencoded component";
  const chars = Array.from(part);
  if (chars.length !== 1) return "";
  const codePoint = chars[0].codePointAt(0);
  const own = ownEnglish(dict, codePoint, mode);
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

function findCompound(dict, chars, index, mode = "classical") {
  const maxLen = Math.min(dict.maxLen || 1, chars.length);
  let fallback = null;
  for (let len = maxLen; len >= 2; len--) {
    const startMin = Math.max(0, index - len + 1);
    const startMax = Math.min(index, chars.length - len);
    for (let start = startMin; start <= startMax; start++) {
      const key = chars.slice(start, start + len).join("");
      const raw = rawGlosses(dict, key);
      if (edgedByParticle(key) && !isClassicalGloss(raw)) continue;
      if (mode !== "modern" && isModernOnlyGloss(raw) && !isClassicalGloss(raw)) continue;
      const views = realViews(dict, key, { compounds: true, mode });
      if (!views.length) continue;
      const found = {
        text: key,
        pinyin: views.map((item) => item.pinyin).filter(Boolean).join("; "),
        gloss: views.map((item) => item.gloss).join(" · "),
      };
      if (mode !== "modern" && isClassicalGloss(raw)) return found;
      if (!fallback) fallback = found;
    }
  }
  return fallback;
}

function rawGlosses(dict, key) {
  const hits = asList(dict.idx[key]) || [];
  return hits.map((index) => dict.entries[index]?.[1] || "").join(" / ");
}

function resolveXref(dict, key, depth, seen, mode = "classical") {
  if (depth > 3 || seen.has(key)) return null;
  seen.add(key);
  const direct = realViews(dict, key, { mode });
  if (direct.length) {
    return {
      gloss: direct.map((item) => item.gloss).join(" · "),
      pinyin: direct.map((item) => item.pinyin).filter(Boolean).join("; "),
      note: "",
    };
  }
  for (const index of asList(dict.idx[key]) || []) {
    for (const sense of splitSenses(dict.entries[index]?.[1] || "")) {
      const link = xrefTarget(sense);
      if (!link || seen.has(link.target)) continue;
      const resolved = resolveXref(dict, link.target, depth + 1, seen, mode);
      if (!resolved?.gloss) continue;
      const note = link.kind === "variant" ? `variant of ${link.target}` : `see ${link.target}`;
      return { ...resolved, note: resolved.note || note };
    }
  }
  return null;
}

/**
 * Look up the code point at `index` inside `text`.
 * `nearby` is optional raw text used only for textual-variant notes.
 */
export function lookup(dict, text, index = 0, nearby = "", mode = "classical") {
  mode = normalizeMode(mode);
  const chars = Array.from(text || "");
  if (!chars.length) {
    return emptyResult("Nothing under the pointer.");
  }
  if (index < 0 || index >= chars.length) index = 0;
  const hovered = chars[index];
  const codePoint = hovered.codePointAt(0);
  const matched = hovered;
  const single = String.fromCodePoint(codePoint);
  const record = unihanRecord(dict, codePoint);
  let cedict = cedictOfChar(dict, hovered, mode);
  let xrefNote = "";
  if (!cedict.length) {
    const resolved = resolveXref(dict, hovered, 0, new Set(), mode);
    if (resolved?.gloss && resolved.note && !englishLeadProblem(resolved.gloss)) {
      cedict = [{ pinyin: resolved.pinyin, gloss: resolved.gloss, trad: "", simp: "" }];
      xrefNote = resolved.note;
    }
  }
  const compound = findCompound(dict, chars, index, mode);
  const sources = [];
  let pinyin = "";
  let unihanDefinition = "";
  let wiktionary = "";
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
  if (mandarin) {
    sources.push("Unihan kMandarin");
    pinyin = mergePinyin(mandarin, pinyin);
  } else if (record?.alt) {
    sources.push("Unihan reading");
    pinyin = pinyin || record.alt;
  }
  if (record?.d && !cedict.length && !englishLeadProblem(record.d, mode)) {
    unihanDefinition = record.d;
    sources.push("Unihan kDefinition");
  }
  if (!cedict.length && !unihanDefinition && record?.extra) otherReadings = record.extra;
  if (!cedict.length && !unihanDefinition) {
    const wiki = dict.wk?.[hexUpper(codePoint)] || "";
    const wikiSenses = wiki ? sensesForMode(wiki, mode) : [];
    const wikiGloss = wikiSenses.join(" / ");
    if (wikiGloss && !englishLeadProblem(wikiGloss, mode)) {
      wiktionary = wikiGloss;
      sources.push("English Wiktionary");
    }
  }

  const hasEnglish = Boolean(cedict.length || unihanDefinition || wiktionary);
  let variants = directVariants(dict, codePoint, mode);
  let variantMeaning = null;
  if (!hasEnglish) {
    const resolved = resolveVariant(dict, codePoint, 0, new Set(), mode);
    if (resolved && !resolved.spoof) {
      variantMeaning = resolved;
      const label = RELATION[resolved.kind] || "Variant";
      sources.push(`Unihan variant (${label})`);
    }
  }
  if (hasEnglish || variantMeaning) {
    variants = variants.filter((item) => item.kind === "compat" || item.kind === "trad" || item.kind === "simp" || item.kind === "z");
  }

  const translations = translationEntries(dict, codePoint, hasEnglish);
  for (const item of translations) {
    sources.push(item.en ? `Translation of ${item.label}` : item.label);
  }

  const showIds = !hasEnglish && !variantMeaning && !translations.length;
  let ids = null;
  if (showIds && dict.ids) {
    const stored = dict.ids[hexUpper(codePoint)];
    if (stored) {
      const described = describeIDS(stored, dict.comp || {});
        if (described && (described.parts.length > 1 || described.sequence !== single)) {
        ids = {
          approximate: described.approximate,
          plain: plainLayout(described.tree, (part) => tinyGloss(dict, part, mode)),
          parts: described.parts.map((part) => ({ char: part, gloss: tinyGloss(dict, part, mode) })),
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
  if (translations.some((item) => item.zh) && !translations.some((item) => item.en)) tier = "chinese";
  if (translations.some((item) => item.en)) tier = "translated";
  if (variantMeaning) tier = "variant";
  if (wiktionary) tier = "wiktionary";
  if (unihanDefinition) tier = "unihan";
  if (cedict.length) tier = "cedict";

  const block = blockName(codePoint);
  const metaParts = [`U+${hexUpper(codePoint)}`];
  if (block) metaParts.push(block);
  if (radicalText) metaParts.push(radicalText);
  const meta = metaParts.join(" · ");

  let fallbackNote = "";
  if (!hasEnglish && !variantMeaning && !translations.length) {
    fallbackNote = ids
      ? "No dictionary defines this character. The line below names its parts."
      : "No dictionary definition or component breakdown is on record for this character.";
    if (radicalText) sources.push("Unihan kRSUnicode");
    if (!sources.length) sources.push(block ? "Unicode" : "code point");
  }

  const alternateForm = alternateOf(cedict, hovered);
  const note = selectNote(dict, hovered, compound?.text || hovered, nearby);
  const indexes = !cedict.length && !unihanDefinition ? record?.ix || "" : "";

  const result = {
    matched,
    matchStart: index,
    matchLength: 1,
    hovered,
    codePoint,
    pinyin,
    cedict,
    compound,
    xrefNote,
    unihanDefinition,
    wiktionary,
    translations,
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
    mode,
  };
  result.visibleText = renderText(result);
  return repairLead(result);
}

export function leadProblem(result) {
  if (!result || result.tier === "empty") return "empty";
  const mode = normalizeMode(result.mode);
  let english = "";
  if (result.cedict?.length) english = result.cedict[0].gloss;
  else if (result.unihanDefinition) english = result.unihanDefinition;
  else if (result.wiktionary) english = result.wiktionary;
  else if (result.variantMeaning?.gloss) english = result.variantMeaning.gloss;
  else english = (result.translations || []).find((item) => item.en)?.en || "";
  if (english) return englishLeadProblem(english, mode);
  if ((result.translations || []).some((item) => item.zh)) return "";
  if (result.ids?.plain || result.fallbackNote) return "";
  return result.meta ? "metadata" : "empty";
}

function repairLead(result) {
  if (!leadProblem(result)) return result;
  const mode = normalizeMode(result.mode);
  result.cedict = (result.cedict || []).filter((item) => !englishLeadProblem(item.gloss, mode));
  if (englishLeadProblem(result.unihanDefinition, mode)) result.unihanDefinition = "";
  if (englishLeadProblem(result.wiktionary, mode)) result.wiktionary = "";
  if (result.variantMeaning && englishLeadProblem(result.variantMeaning.gloss, mode)) result.variantMeaning = null;
  result.translations = (result.translations || []).map((item) => (
    item.en && englishLeadProblem(item.en, "modern") ? { ...item, en: "" } : item
  )).filter((item) => item.en || item.zh);
  if (!result.ids?.plain && !result.fallbackNote && !(result.translations || []).some((item) => item.zh)) {
    result.fallbackNote = "No dictionary definition or component breakdown is on record for this character.";
  }
  if (!result.cedict.length && !result.unihanDefinition && !result.wiktionary && result.tier === "cedict") {
    result.tier = result.translations?.some((item) => item.en) ? "translated" : result.ids ? "ids" : "codepoint";
  }
  result.visibleText = renderText(result);
  return result;
}

function clipText(text, limit) {
  if (!text || text.length <= limit) return text || "";
  const cut = text.slice(0, limit);
  const punct = Math.max(cut.lastIndexOf("。"), cut.lastIndexOf("；"), cut.lastIndexOf("，"));
  if (punct >= 24) return cut.slice(0, punct + 1);
  return `${cut}…`;
}

function translationEntries(dict, codePoint, hasEnglish) {
  const items = dict.tr?.[hexUpper(codePoint)] || [];
  return items.filter((item) => {
    if (!item.zh && !item.en) return false;
    if (item.label === "維基詞典" && hasEnglish) return false;
    return true;
  });
}

function tinyGloss(dict, part, mode = "classical") {
  const full = shortGloss(dict, part, mode);
  if (!full) return "";
  const bit = full.replace(/"/g, "").split(/\(|,|;| in /)[0].trim();
  return bit.length > 24 ? `${bit.slice(0, 24)}…` : bit;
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
  if (result.xrefNote) lines.push(result.xrefNote);
  if (result.compound?.text) lines.push(`In ${result.compound.text}: ${result.compound.gloss}`);
  if (result.unihanDefinition) lines.push(result.unihanDefinition);
  if (result.wiktionary) lines.push(result.wiktionary);
  for (const item of result.translations || []) {
    if (item.en) lines.push(`Translation of ${item.label}`, item.en, item.zh);
    else lines.push(item.label, item.zh, item.partial);
  }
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
  if (result.ids?.plain) lines.push(result.ids.plain);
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
export function coverage(dict, mode = "classical") {
  const buckets = {
    cedict: 0,
    unihan: 0,
    wiktionary: 0,
    variant: 0,
    translated: 0,
    chinese: 0,
    ids: 0,
    radical: 0,
    codepoint: 0,
    empty: 0,
  };
  const overlap = { cedict: 0, unihan: 0, wiktionary: 0, variant: 0, translated: 0, ids: 0, radical: 0 };
  const total = dict.ideographs.length;
  for (let i = 0; i < total; i++) {
    const codePoint = dict.ideographs[i];
    const result = lookup(dict, String.fromCodePoint(codePoint), 0, "", mode);
    const bucket = classify(result);
    buckets[bucket] = (buckets[bucket] || 0) + 1;
    if (result.cedict?.length) overlap.cedict++;
    if (result.unihanDefinition) overlap.unihan++;
    if (result.wiktionary) overlap.wiktionary++;
    if (result.variantMeaning) overlap.variant++;
    if (result.translations?.length) overlap.translated++;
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

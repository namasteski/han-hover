import { execFileSync } from "node:child_process";
import * as esbuild from "esbuild";
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync, cpSync, rmSync, mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { CJK_BLOCKS, hexUpper, isCJKIdeograph } from "../src/lib/cjk.js";
import { convertPinyin } from "../src/lib/pinyin.js";
import notesFile from "../src/notes.json" with { type: "json" };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cache = path.join(root, "data", "cache");
const dist = path.join(root, "dist");
const release = path.join(root, "release");

const URLS = {
  cedict: "https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz",
  unihan: "https://www.unicode.org/Public/18.0.0/ucd/Unihan.zip",
  blocks: "https://www.unicode.org/Public/18.0.0/ucd/Blocks.txt",
  ids: "https://babelstone.co.uk/CJK/IDS.TXT",
};

const VARIANT_PROPS = {
  kTraditionalVariant: "trad",
  kSimplifiedVariant: "simp",
  kSemanticVariant: "sem",
  kSpecializedSemanticVariant: "ssem",
  kZVariant: "z",
  kSpoofingVariant: "spoof",
  kCompatibilityVariant: "compat",
  kJapaneseNewVariant: "jnew",
  kJapaneseOldVariant: "jold",
};

const INDEX_PROPS = {
  kKangXi: "Kangxi",
  kHanYu: "Hanyu Da Zidian",
  kIRGHanyuDaZidian: "Hanyu Da Zidian",
  kMorohashi: "Morohashi",
  kDaeJaweon: "Dae Jaweon",
};

const IDS_PREFER = ["G", "T", "H", "J", "K", "V", "P", "S", "U"];

mkdirSync(cache, { recursive: true });

await download(URLS.cedict, path.join(cache, "cedict.txt.gz"));
await download(URLS.unihan, path.join(cache, "Unihan.zip"));
await download(URLS.blocks, path.join(cache, "Blocks.txt"));
await download(URLS.ids, path.join(cache, "IDS.TXT"));
unpackUnihan();

const cedict = parseCedict(path.join(cache, "cedict.txt.gz"));
const unihan = await parseUnihan(path.join(cache, "unihan"));
const ids = parseIds(path.join(cache, "IDS.TXT"));
execFileSync("python3", [path.join(root, "scripts", "extract_extra.py")], { stdio: "inherit" });
execFileSync("python3", [path.join(root, "scripts", "translate_glosses.py")], { stdio: "inherit" });
const extra = JSON.parse(readFileSync(path.join(cache, "extra-glosses.json"), "utf8"));
const translated = JSON.parse(readFileSync(path.join(cache, "translations.json"), "utf8"));
const payload = assemble(cedict, unihan, ids, extra, translated);
const json = JSON.stringify(payload);
const gz = gzipSync(Buffer.from(json), { level: 9 });

rmSync(dist, { recursive: true, force: true });
mkdirSync(path.join(dist, "data"), { recursive: true });
mkdirSync(path.join(dist, "lib"), { recursive: true });
mkdirSync(path.join(dist, "icons"), { recursive: true });
mkdirSync(path.join(dist, "demo"), { recursive: true });

for (const file of ["manifest.json", "background.js", "popup.html", "popup.js", "popup.css"]) {
  cpSync(path.join(root, "src", file), path.join(dist, file));
}
await esbuild.build({
  entryPoints: [path.join(root, "src", "content.js")],
  bundle: true,
  format: "iife",
  outfile: path.join(dist, "content.js"),
  target: "chrome111",
  legalComments: "none",
});
cpSync(path.join(root, "src", "lib"), path.join(dist, "lib"), { recursive: true });
ensureIcons();
cpSync(path.join(root, "src", "icons"), path.join(dist, "icons"), { recursive: true });
cpSync(path.join(root, "demo", "chapter14.html"), path.join(dist, "demo", "chapter14.html"));
writeFileSync(path.join(dist, "data", "dictionary.json.gz"), gz);
writeFileSync(path.join(dist, "DATA-LICENSES.txt"), licenses(cedict.header));

mkdirSync(release, { recursive: true });
const zipPath = path.join(release, "han-hover.zip");
rmSync(zipPath, { force: true });
const staging = mkdtempSync(path.join(tmpdir(), "han-hover-"));
cpSync(dist, path.join(staging, "han-hover"), { recursive: true });
execFileSync("zip", ["-r", "-q", "-9", zipPath, "han-hover"], { cwd: staging });
rmSync(staging, { recursive: true, force: true });

const report = {
  cedictEntries: cedict.entries.length,
  cedictKeys: cedict.keyCount,
  cedictDate: cedict.date,
  maxWordLen: cedict.maxLen,
  ideographs: payload.ideographsCount,
  withDefinition: unihan.definitionCount,
  withMandarin: unihan.mandarinCount,
  withIds: Object.keys(payload.ids).length,
  jsonBytes: Buffer.byteLength(json),
  gzipBytes: gz.length,
  zipBytes: statSync(zipPath).size,
};
writeFileSync(path.join(root, "data", "build-stats.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log("extension:", dist);
console.log("zip:", zipPath);

const obsidianOut = path.join(root, "release", "obsidian", "han-hover");
rmSync(path.join(root, "release", "obsidian"), { recursive: true, force: true });
mkdirSync(path.join(obsidianOut, "data"), { recursive: true });
cpSync(path.join(root, "obsidian-plugin", "manifest.json"), path.join(obsidianOut, "manifest.json"));
cpSync(path.join(root, "obsidian-plugin", "styles.css"), path.join(obsidianOut, "styles.css"));
cpSync(path.join(dist, "data", "dictionary.json.gz"), path.join(obsidianOut, "data", "dictionary.json.gz"));
cpSync(path.join(dist, "DATA-LICENSES.txt"), path.join(obsidianOut, "DATA-LICENSES.txt"));
await esbuild.build({
  entryPoints: [path.join(root, "obsidian-plugin", "src", "main.js")],
  bundle: true,
  format: "cjs",
  platform: "browser",
  target: "es2020",
  outfile: path.join(obsidianOut, "main.js"),
  external: ["obsidian"],
  legalComments: "none",
});
await esbuild.build({
  entryPoints: [path.join(root, "obsidian-plugin", "src", "dict-worker.js")],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "es2020",
  outfile: path.join(obsidianOut, "dict-worker.js"),
  legalComments: "none",
});
const obsidianZip = path.join(release, "han-hover-obsidian.zip");
rmSync(obsidianZip, { force: true });
const obsidianStage = mkdtempSync(path.join(tmpdir(), "han-hover-obsidian-"));
cpSync(obsidianOut, path.join(obsidianStage, "han-hover"), { recursive: true });
execFileSync("zip", ["-r", "-q", "-9", obsidianZip, "han-hover"], { cwd: obsidianStage });
rmSync(obsidianStage, { recursive: true, force: true });
console.log("obsidian:", obsidianOut);
console.log("obsidianZip:", obsidianZip, statSync(obsidianZip).size);

async function download(url, dest) {
  if (existsSync(dest) && statSync(dest).size > 0) {
    console.log("cached", path.basename(dest));
    return;
  }
  console.log("download", url);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  writeFileSync(dest, bytes);
}

function unpackUnihan() {
  const dir = path.join(cache, "unihan");
  const marker = path.join(dir, "Unihan_Readings.txt");
  if (existsSync(marker)) return;
  mkdirSync(dir, { recursive: true });
  execFileSync("unzip", ["-o", "-q", path.join(cache, "Unihan.zip"), "-d", dir]);
}

function parseCedict(file) {
  const text = execFileSync("gzip", ["-dc", file], { maxBuffer: 64 * 1024 * 1024 }).toString("utf8");
  const header = [];
  const entries = [];
  const seen = new Map();
  const keys = new Map();
  let date = "";
  let skipped = 0;
  let maxLen = 1;
  const lineRe = /^(\S+)\s+(\S+)\s+\[([^\]]*)\]\s+\/(.*)\/\s*$/;
  for (const rawLine of text.split(/\n/)) {
    const line = rawLine.replace(/\r$/, "");
    if (!line) continue;
    if (line.startsWith("#")) {
      if (header.length < 40) header.push(line);
      const dated = line.match(/#! date=(.+)/);
      if (dated) date = dated[1];
      continue;
    }
    const match = line.match(lineRe);
    if (!match) {
      skipped++;
      continue;
    }
    const trad = match[1];
    const simp = match[2];
    const pinyin = match[3].trim().replace(/\s+/g, " ");
    const gloss = match[4]
      .split("/")
      .map((part) => part.trim())
      .filter(Boolean)
      .join(" / ");
    const signature = `${trad}\n${simp}\n${pinyin}\n${gloss}`;
    let id = seen.get(signature);
    if (id == null) {
      id = entries.length;
      entries.push([pinyin, gloss, trad, simp]);
      seen.set(signature, id);
    }
    addKey(keys, trad, id);
    if (simp !== trad) addKey(keys, simp, id);
    maxLen = Math.max(maxLen, Array.from(trad).length, Array.from(simp).length);
  }
  const idx = {};
  for (const [key, value] of keys) idx[key] = value;
  console.log(`CC-CEDICT entries ${entries.length}, keys ${keys.size}, skipped ${skipped}, max length ${maxLen}`);
  return { entries, idx, keyCount: keys.size, maxLen, date, header: header.join("\n"), skipped };
}

function addKey(keys, key, id) {
  const current = keys.get(key);
  if (current == null) keys.set(key, id);
  else if (typeof current === "number") {
    if (current !== id) keys.set(key, [current, id]);
  } else if (!current.includes(id)) current.push(id);
}

async function parseUnihan(dir) {
  const files = [
    "Unihan_DictionaryIndices.txt",
    "Unihan_DictionaryLikeData.txt",
    "Unihan_IRGSources.txt",
    "Unihan_NumericValues.txt",
    "Unihan_OtherMappings.txt",
    "Unihan_RadicalStrokeCounts.txt",
    "Unihan_Readings.txt",
    "Unihan_Variants.txt",
  ];
  const rich = new Map();
  const rs = new Map();
  const seen = new Set();
  let definitionCount = 0;
  let mandarinCount = 0;
  for (const file of files) {
    const full = path.join(dir, file);
    if (!existsSync(full)) throw new Error(`missing ${file}`);
    const rl = createInterface({ input: createReadStream(full), crlfDelay: Infinity });
    for await (const line of rl) {
      if (!line || line.startsWith("#")) continue;
      const parts = line.split("\t");
      if (parts.length < 3 || !parts[0].startsWith("U+")) continue;
      const codePoint = Number.parseInt(parts[0].slice(2), 16);
      if (!isCJKIdeograph(codePoint)) continue;
      seen.add(codePoint);
      const prop = parts[1];
      const value = parts.slice(2).join("\t");
      if (prop === "kRSUnicode") {
        rs.set(codePoint, value);
        continue;
      }
      if (prop === "kDefinition") {
        slot(rich, codePoint).d = value;
        definitionCount++;
        continue;
      }
      if (prop === "kMandarin") {
        slot(rich, codePoint).m = convertPinyin(value);
        mandarinCount++;
        continue;
      }
      if (prop === "kHanyuPinyin" || prop === "kTGHZ2013" || prop === "kXHC1983" || prop === "kHanyuPinlu") {
        const readings = readingsFromField(value);
        const bag = slot(rich, codePoint);
        bag.altList = bag.altList || [];
        for (const reading of readings) {
          if (!bag.altList.includes(reading)) bag.altList.push(reading);
        }
        continue;
      }
      if (prop === "kCantonese" || prop === "kJapanese" || prop === "kJapaneseOn" || prop === "kJapaneseKun" || prop === "kHangul" || prop === "kVietnamese" || prop === "kFanqie") {
        const bag = slot(rich, codePoint);
        bag.extraList = bag.extraList || [];
        bag.extraList.push(`${readingLabel(prop)} ${clip(value, 80)}`);
        continue;
      }
      if (INDEX_PROPS[prop]) {
        const bag = slot(rich, codePoint);
        bag.indexList = bag.indexList || [];
        const label = INDEX_PROPS[prop];
        if (!bag.indexList.some((item) => item.startsWith(label))) bag.indexList.push(`${label} ${value}`);
        continue;
      }
      if (VARIANT_PROPS[prop]) {
        const bag = slot(rich, codePoint);
        bag.v = bag.v || [];
        const seenPairs = bag.seenPairs || (bag.seenPairs = new Set());
        for (const target of value.match(/U\+[0-9A-F]+/g) || []) {
          const hex = hexUpper(Number.parseInt(target.slice(2), 16));
          const key = `${VARIANT_PROPS[prop]}:${hex}`;
          if (seenPairs.has(key)) continue;
          seenPairs.add(key);
          bag.v.push([VARIANT_PROPS[prop], hex]);
        }
      }
    }
    console.log("parsed", file);
  }
  console.log(`Unihan ideographs ${seen.size}, kDefinition ${definitionCount}, kMandarin ${mandarinCount}`);
  return { rich, rs, seen, definitionCount, mandarinCount };
}

function slot(rich, codePoint) {
  let bag = rich.get(codePoint);
  if (!bag) {
    bag = {};
    rich.set(codePoint, bag);
  }
  return bag;
}

function readingsFromField(value) {
  const cleaned = value.replace(/\([^)]*\)/g, " ");
  const found = [];
  const colon = /:([^\s]+)/g;
  let match;
  let any = false;
  while ((match = colon.exec(cleaned))) {
    any = true;
    for (const part of match[1].split(",")) {
      const reading = convertPinyin(part);
      if (reading && !found.includes(reading)) found.push(reading);
    }
  }
  if (!any) {
    const reading = convertPinyin(cleaned);
    if (reading) found.push(reading);
  }
  return found;
}

function readingLabel(prop) {
  return {
    kCantonese: "Cantonese",
    kJapanese: "Japanese",
    kJapaneseOn: "Japanese on",
    kJapaneseKun: "Japanese kun",
    kHangul: "Korean",
    kVietnamese: "Vietnamese",
    kFanqie: "Fanqie",
  }[prop] || prop;
}

function clip(value, max) {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function parseIds(file) {
  const text = readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const components = {};
  const ids = {};
  let kept = 0;
  for (const rawLine of text.split(/\n/)) {
    const line = rawLine.replace(/\r$/, "");
    const component = line.match(/^#\t\{(\d+)\}/);
    if (component) {
      const fields = line.split("\t");
      const last = fields[fields.length - 1].trim();
      if (last && last !== "？" && !last.startsWith("(") && /[⿰-⿿㇯{]|[\u3400-\u9FFF]/u.test(last)) {
        components[component[1]] = last;
      }
      continue;
    }
    if (!line.startsWith("U+")) continue;
    const fields = line.split("\t");
    if (fields.length < 3) continue;
    const codePoint = Number.parseInt(fields[0].slice(2), 16);
    if (!isCJKIdeograph(codePoint)) continue;
    const sequences = [];
    const blob = fields.slice(2).join("\t");
    const re = /\^([^$]+)\$(\(([^)]*)\))?/g;
    let match;
    while ((match = re.exec(blob))) {
      sequences.push({ ids: match[1], sources: match[3] || "" });
    }
    if (!sequences.length) continue;
    const chosen = chooseIds(sequences);
    let sequence = chosen.ids;
    const approximate = sequence.startsWith("〾");
    sequence = sequence.replace(/^〾+/, "");
    const character = String.fromCodePoint(codePoint);
    if (!sequence || sequence === character) continue;
    ids[hexUpper(codePoint)] = approximate ? `~${sequence}` : sequence;
    kept++;
  }
  console.log(`IDS sequences kept ${kept}, numbered components ${Object.keys(components).length}`);
  return { ids, components };
}

function chooseIds(sequences) {
  for (const letter of IDS_PREFER) {
    const found = sequences.find((item) => item.sources.includes(letter));
    if (found) return found;
  }
  return sequences[0];
}

function packTranslations(translated) {
  const labels = { sw: "說文解字", kx: "康熙字典", zw: "維基詞典" };
  const packed = {};
  for (const bucket of ["sw", "kx", "zw"]) {
    for (const [key, item] of Object.entries(translated[bucket] || {})) {
      if (!item?.zh && !item?.en) continue;
      packed[key] = packed[key] || [];
      packed[key].push({
        label: labels[bucket],
        en: item.en || "",
        zh: item.zh || "",
        partial: item.partial || "",
      });
    }
  }
  return packed;
}

function assemble(cedict, unihan, ids, extra, translated) {
  const codePoints = [...unihan.seen].sort((a, b) => a - b);
  const rs = codePoints.map((codePoint) => unihan.rs.get(codePoint) || "");
  const u = {};
  for (const [codePoint, bag] of unihan.rich) {
    const pub = {};
    if (bag.d) pub.d = bag.d;
    if (bag.m) pub.m = bag.m;
    if (!bag.d && bag.altList?.length) {
      const extra = bag.altList.filter((reading) => reading && reading !== bag.m);
      if (!bag.m && extra.length) pub.alt = extra.slice(0, 6).join(", ");
      else if (bag.m && extra.length) pub.alt = extra.slice(0, 4).join(", ");
    }
    if (!bag.d && bag.extraList?.length) pub.extra = bag.extraList.slice(0, 6).join(" · ");
    if (!bag.d && bag.indexList?.length) pub.ix = bag.indexList.join(" · ");
    if (bag.v?.length) pub.v = bag.v;
    if (Object.keys(pub).length) u[hexUpper(codePoint)] = pub;
  }
  const ideographs = encodeU32(codePoints);
  return {
    maxLen: cedict.maxLen,
    about: {
      cedict: `CC-CEDICT ${cedict.date || ""} (MDBG), CC BY-SA 4.0`.replace("  ", " "),
      unihan: "Unicode Unihan 18.0.0",
      ids: "BabelStone IDS (Andrew West), file date 2025-06-27",
      wk: "English Wiktionary, CC BY-SA 4.0",
      classical: "說文解字 · 康熙字典 · 維基詞典",
    },
    wk: extra.wk,
    tr: packTranslations(translated),
    blocks: CJK_BLOCKS,
    entries: cedict.entries,
    idx: cedict.idx,
    u,
    ids: ids.ids,
    comp: ids.components,
    rs,
    ideographs,
    ideographsCount: codePoints.length,
    notes: notesFile.notes,
  };
}

function encodeU32(values) {
  const bytes = new Uint8Array(values.length * 4);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < values.length; i++) view.setUint32(i * 4, values[i], true);
  return Buffer.from(bytes).toString("base64");
}

function ensureIcons() {
  const icon = path.join(root, "src", "icons", "icon128.png");
  if (existsSync(icon)) return;
  mkdirSync(path.join(root, "src", "icons"), { recursive: true });
  execFileSync("python3", [path.join(root, "scripts", "make_icons.py"), path.join(root, "src", "icons")]);
}

function licenses(cedictHeader) {
  return `Han Hover dictionary notices
================================

This extension works offline. The popup names the source used for each
result. The notices below travel with the package.

CC-CEDICT
---------
The word list is an adapted index of CC-CEDICT, published by MDBG.
License: Creative Commons Attribution-ShareAlike 4.0 International
https://creativecommons.org/licenses/by-sa/4.0/
Download: https://www.mdbg.net/chinese/dictionary?page=cc-cedict

Changes: entries were parsed into a compact lookup index. Traditional
headwords, simplified headwords, numbered pinyin, and English glosses are
preserved. No glosses were rewritten. The popup converts numbered pinyin
to tone marks and splits traditional|simplified pairs so they are easier
to read. Because this index is adapted from CC-CEDICT, the dictionary
data in dictionary.json.gz is shared under CC BY-SA 4.0.

The CC-CEDICT file header at build time said:

${cedictHeader}

Unicode Unihan
--------------
Unihan 18.0.0
https://www.unicode.org/Public/18.0.0/ucd/Unihan.zip
https://www.unicode.org/reports/tr38/

UNICODE LICENSE V3
Copyright © 1991-2026 Unicode, Inc.

Permission is hereby granted, free of charge, to any person obtaining a
copy of data files and any associated documentation (the "Data Files") or
software and any associated documentation (the "Software") to deal in the
Data Files or Software without restriction, including without limitation
the rights to use, copy, modify, merge, publish, distribute, and/or sell
copies of the Data Files or Software, and to permit persons to whom the
Data Files or Software are furnished to do so, provided that either
(a) this copyright and permission notice appear with all copies of the
Data Files or Software, or (b) this copyright and permission notice appear
in associated Documentation.

THE DATA FILES AND SOFTWARE ARE PROVIDED "AS IS", WITHOUT WARRANTY OF ANY
KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT OF
THIRD PARTY RIGHTS. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR HOLDERS
INCLUDED IN THIS NOTICE BE LIABLE FOR ANY CLAIM, OR ANY SPECIAL INDIRECT
OR CONSEQUENTIAL DAMAGES, OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF
USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE
OF THE DATA FILES OR SOFTWARE.

Except as contained in this notice, the name of a copyright holder shall
not be used in advertising or otherwise to promote the sale, use or other
dealings in these Data Files or Software without prior written authorization
of the copyright holder.

BabelStone IDS
--------------
Ideographic Description Sequences by Andrew West (魏安).
File: https://babelstone.co.uk/CJK/IDS.TXT
File date 2025-06-27, Unicode 16.0, 97,680 entries.
The file header says IDS sequences are facts, not creative compositions,
and that anyone may use the data for personal or commercial purposes
without asking permission or providing attribution. This package attributes
it anyway. The header also says the file draws on IDS data from Kawabata
Taichi, John Knightley, Andrew West, and IRG submissions, edited by
Andrew West. Sequences describe a source glyph (this build prefers a
China G source, then Taiwan T, when the file marks one). They are not a
dictionary definition. Extension J characters added after Unicode 16 may
have no IDS and fall back to the Unihan radical-stroke index.

English translations of Chinese glosses
---------------------------------------
Where a character has no English entry in CC-CEDICT, Unihan, or English
Wiktionary, the card leads with an English line assembled from the Chinese
quotation. Each Chinese word is replaced with the English already recorded
for that word in CC-CEDICT, Unihan kDefinition, or English Wiktionary.
Fanqie spellings are labeled as fanqie, and the Unihan Mandarin reading is
added when one exists. “X本字” is rendered as “original form of X”.
The original Chinese is kept under “Original Chinese”. No meaning is added
that those sources do not state.

English Wiktionary
------------------
English glosses are taken from the English Wiktionary extract published by
kaikki.org (wiktextract), file kaikki.org-dictionary-Chinese.jsonl, from the
enwiktionary dump dated 2026-10-01.
https://kaikki.org/dictionary/Chinese/index.html
https://kaikki.org/dictionary/rawdata.html
Wiktionary text is dual-licensed under CC BY-SA 4.0 and the GNU Free
Documentation License.
https://creativecommons.org/licenses/by-sa/4.0/
https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use

Changes: only single-character Chinese entries with a real English gloss
were kept. Glosses that say only “Han character” were dropped. Up to four
glosses are joined. No gloss was rewritten or translated.

Chinese Wiktionary
------------------
Chinese glosses are taken from the Chinese Wiktionary extract published by
kaikki.org, file zh-extract.jsonl.gz, from the zhwiktionary dump dated
2026-11-01.
https://kaikki.org/dictionary/downloads/zh/zh-extract.jsonl.gz
Same CC BY-SA 4.0 and GFDL terms as Wiktionary.

Changes: only single-character entries with a gloss were kept. Entries
marked no-gloss were dropped. The stored text is an excerpt of at most
180 characters. No gloss was rewritten or translated.

說文解字
--------
The Shuowen Jiezi explanations come from the shuowenjiezi/shuowen dataset,
Copyright 2019 Shuowen.org, Apache License 2.0.
https://github.com/shuowenjiezi/shuowen
https://www.apache.org/licenses/LICENSE-2.0
The classical Shuowen text itself is in the public domain. The Apache
license applies to that dataset. Explanations are copied and, when longer
than the popup can show, cut at a sentence boundary. They are not
translated.

康熙字典
--------
Kangxi Dictionary explanations come from the kx_full.xlsx dataset by
Samson Hoi, MIT License, Copyright (c) 2021 Samson Hoi.
https://github.com/samsonhoi/kangxi-dictionary
The Kangxi text itself is in the public domain. The MIT license applies
to that dataset. The card shows an excerpt of the 康熙字典解釋 field,
cut on a punctuation mark when the entry is long. The wording is not
rewritten.

Extension code
--------------
The extension program and this package are licensed under
Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0).
https://creativecommons.org/licenses/by-sa/4.0/
See LICENSE in the source repository. CC BY-SA 4.0 covers the program
and the adapted dictionary index, because that index adapts CC-CEDICT
and Wiktionary. The upstream notices above still apply to Unihan, the
Shuowen dataset, the Kangxi workbook, and the BabelStone IDS file.
`;
}

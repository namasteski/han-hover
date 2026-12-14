import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import test from "node:test";
import { gunzipSync } from "node:zlib";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const zipPath = path.join(root, "release", "han-hover.zip");
const unpacked = mkdtempSync(path.join(tmpdir(), "han-hover-test-"));
execFileSync("unzip", ["-q", zipPath, "-d", unpacked]);
const extension = path.join(unpacked, "han-hover");
const { prepare, lookup, coverage } = await import(pathToFileURL(path.join(extension, "lib", "lookup.js")).href);
const dict = prepare(JSON.parse(gunzipSync(readFileSync(path.join(extension, "data", "dictionary.json.gz"))).toString("utf8")));

test("捪 has Unihan pinyin mín and an English translation of Shuowen", () => {
  const result = lookup(dict, "捪", 0);
  assert.equal(result.matched, "捪");
  assert.equal(result.pinyin, "mín");
  assert.equal(result.cedict.length, 0);
  assert.equal(result.unihanDefinition, "");
  const shuowen = result.translations.find((item) => item.label === "說文解字");
  const kangxi = result.translations.find((item) => item.label === "康熙字典");
  assert.ok(shuowen);
  assert.match(shuowen.en, /stroke/);
  assert.match(shuowen.en, /imitat|copy|trace/);
  assert.match(shuowen.zh, /撫也/);
  assert.ok(kangxi);
  assert.match(kangxi.en, /mín/);
  assert.match(kangxi.en, /original form of 㨉/i);
  assert.match(kangxi.en, /武巾切/);
  assert.equal(result.tier, "translated");
  assert.match(result.meta, /U\+636A/);
  assert.ok(result.note);
});

test("夷 translates 東方之人 as people of the east", () => {
  const result = lookup(dict, "夷", 0);
  const shuowen = result.translations.find((item) => item.label === "說文解字");
  assert.ok(shuowen);
  assert.match(shuowen.en, /flat|level/);
  assert.match(shuowen.en, /people of the east/i);
  assert.match(shuowen.zh, /東方之人/);
});

test("搏 keeps Unihan seize and translates 索持 with grasp", () => {
  const result = lookup(dict, "搏", 0);
  assert.match(result.cedict.map((item) => item.gloss).join(" "), /seize/i);
  const shuowen = result.translations.find((item) => item.label === "說文解字");
  assert.ok(shuowen);
  assert.match(shuowen.en, /grasp/);
  assert.match(shuowen.en, /search|demand/);
  assert.match(shuowen.zh, /索持/);
});

test("一 keeps the Shuowen sentence even without an English translation of it", () => {
  const result = lookup(dict, "一", 0);
  assert.equal(result.tier, "cedict");
  const shuowen = result.translations.find((item) => item.label === "說文解字");
  assert.ok(shuowen);
  assert.match(shuowen.zh, /惟初太始/);
  assert.equal(shuowen.en, "");
});

test("道 comes from CC-CEDICT", () => {
  const result = lookup(dict, "道", 0);
  assert.equal(result.matched, "道");
  assert.match(result.pinyin, /dào/);
  assert.equal(result.tier, "cedict");
  assert.match(result.cedict.map((item) => item.gloss).join(" "), /way|path|road|principle|method|doctrine|say/i);
  assert.ok(result.sources.includes("CC-CEDICT"));
  assert.ok(result.translations.some((item) => /road/i.test(item.en)));
});

test("道德 keeps each character's meaning and notes the compound", () => {
  const dao = lookup(dict, "道德", 0);
  assert.equal(dao.hovered, "道");
  assert.equal(dao.matched, "道");
  assert.match(dao.pinyin, /dào/);
  assert.match(dao.cedict.map((item) => item.gloss).join(" "), /way|path|road|principle/);
  assert.equal(dao.compound.text, "道德");
  assert.match(dao.compound.gloss, /virtue|morality|ethics/);
  const de = lookup(dict, "道德", 1);
  assert.equal(de.hovered, "德");
  assert.match(de.cedict.map((item) => item.gloss).join(" "), /virtue|goodness|morality/);
  assert.doesNotMatch(de.cedict.map((item) => item.gloss).join(" "), /Germany/);
});

test("玄之又玄 keeps the hovered character and the classical phrase", () => {
  const result = lookup(dict, "玄之又玄", 2);
  assert.equal(result.hovered, "又");
  assert.equal(result.matched, "又");
  assert.match(result.pinyin, /yòu/);
  assert.equal(result.compound.text, "玄之又玄");
  assert.match(result.compound.gloss, /mystery/i);
});

test("無為 keeps the Daoist sense and drops the city name", () => {
  const gloss = (result) => result.compound?.gloss || "";
  const traditional = lookup(dict, "無為", 1);
  const simplified = lookup(dict, "无为", 0);
  assert.equal(traditional.hovered, "為");
  assert.equal(simplified.hovered, "无");
  assert.equal(traditional.compound.text, "無為");
  assert.equal(simplified.compound.text, "无为");
  assert.match(gloss(traditional), /inaction|laissez-faire|Daoist/i);
  assert.match(gloss(simplified), /inaction|laissez-faire|Daoist/i);
  assert.doesNotMatch(gloss(traditional), /市/);
  assert.doesNotMatch(gloss(simplified), /市/);
});

test("知 in 知乎 leads with know, not the website", () => {
  const result = lookup(dict, "知乎", 0);
  assert.equal(result.hovered, "知");
  assert.equal(result.matched, "知");
  assert.match(result.cedict.map((item) => item.gloss).join(" "), /to know|to be aware/);
  assert.equal(result.compound, null);
  assert.doesNotMatch(result.visibleText, /Zhihu|zhihu\.com/);
  const particle = lookup(dict, "知乎", 1);
  assert.equal(particle.hovered, "乎");
  assert.match(particle.cedict.map((item) => item.gloss).join(" "), /particle|in \/ at|question/i);
  assert.equal(particle.compound, null);
});

test("愛 in 愛民 leads with love, not a district cross-reference", () => {
  for (const text of ["愛民", "爱民"]) {
    const result = lookup(dict, text, 0);
    assert.equal(result.hovered, text[0]);
    assert.match(result.cedict.map((item) => item.gloss).join(" "), /to love|affection/);
    assert.equal(result.compound, null);
    assert.doesNotMatch(result.visibleText, /愛民區|爱民区|Aimin/);
  }
});

test("punctuation breaks a word", () => {
  assert.equal(lookup(dict, "道，德", 0).matched, "道");
  assert.equal(lookup(dict, "道，德", 2).matched, "德");
});

test("Extension B character U+20000 survives a surrogate pair", () => {
  const character = String.fromCodePoint(0x20000);
  assert.equal(character.length, 2);
  const alone = lookup(dict, character, 0);
  assert.equal(alone.matched, character);
  assert.equal(alone.pinyin, "hē");
  assert.match(alone.unihanDefinition, /breathing/);
  assert.match(alone.meta, /Extension B/);
  assert.equal(alone.codePoint, 0x20000);

  const text = `道${character}德`;
  const surrounded = lookup(dict, text, 1);
  assert.equal(Array.from(text).length, 3);
  assert.equal(surrounded.matched, character);
  assert.equal(surrounded.hovered, character);
  assert.equal(surrounded.matched.codePointAt(0), 0x20000);
  assert.equal(surrounded.pinyin, "hē");
});

test("compatibility ideograph U+FA30 shows the standard form 侮", () => {
  const character = String.fromCodePoint(0xfa30);
  const result = lookup(dict, character, 0);
  assert.equal(result.cedict.length, 0);
  assert.equal(result.unihanDefinition, "");
  assert.equal(result.tier, "variant");
  assert.equal(result.variantMeaning.char, "侮");
  assert.match(result.variantMeaning.pinyin, /wǔ/);
  assert.match(result.variantMeaning.gloss, /insult|ridicule|disgrace|bully|humiliate/i);
  assert.match(result.visibleText, /侮/);
  assert.match(result.meta, /Compatibility/);
});

test("the chapter 14 note is not attached to an ordinary 搏", () => {
  assert.equal(lookup(dict, "搏", 0, "搏斗").note, null);
  const inContext = lookup(dict, "搏之不得", 0, "搏之不得，名曰微");
  assert.ok(inContext.note);
  assert.match(inContext.note.text, /捪/);
});

test("every Unihan ideograph shows a definition or a fallback", { timeout: 180000 }, () => {
  const report = coverage(dict);
  const shown = report.total - report.empty;
  console.log(JSON.stringify({ ...report, percentShown: Number(report.percentShown.toFixed(4)) }, null, 2));
  writeFileSync(path.join(root, "coverage-report.json"), `${JSON.stringify(report, null, 2)}\n`);
  assert.ok(report.total > 90000, `expected a full Unihan ideograph list, got ${report.total}`);
  assert.equal(report.empty, 0);
  assert.equal(shown, report.total);
  assert.equal(report.percentShown, 100);
  rmSync(unpacked, { recursive: true, force: true });
});

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditDictionary, auditText, loadPackagedDictionary } from "../scripts/audit-cards.mjs";
import { lookup } from "../src/lib/lookup.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dict = loadPackagedDictionary();
const tao = readFileSync(path.join(root, "test/fixtures/tao-te-ching.txt"), "utf8");
const analects = readFileSync(path.join(root, "test/fixtures/analects-sample.txt"), "utf8");

test("every character card leads with a real meaning or a fallback", { timeout: 180000 }, () => {
  for (const mode of ["classical", "modern"]) {
    const report = auditDictionary(dict, mode);
    assert.equal(report.total, 102999);
    assert.equal(report.flags, 0, JSON.stringify({ mode, samples: report.samples, counts: report.counts }));
  }
});

test("Tao Te Ching and the Analects sample have no empty or name-only cards", { timeout: 180000 }, () => {
  const chapters = tao.split(/^## /m).filter((part) => /^\d+/.test(part));
  assert.equal(chapters.length, 81);
  for (const mode of ["classical", "modern"]) {
    const dao = auditText(dict, tao, "tao-te-ching", mode);
    const ru = auditText(dict, analects, "analects-sample", mode);
    assert.equal(dao.flags, 0, JSON.stringify({ mode, samples: dao.samples }));
    assert.equal(ru.flags, 0, JSON.stringify({ mode, samples: ru.samples }));
    assert.ok(dao.total > 5000);
  }
});

test("Classical 日 leaves out the vulgar sense and keeps the classical glosses", () => {
  const classical = lookup(dict, "日", 0, "", "classical");
  const modern = lookup(dict, "日", 0, "", "modern");
  const classicalLead = classical.cedict.map((item) => item.gloss).join(" ");
  const modernLead = modern.cedict.map((item) => item.gloss).join(" ");
  assert.match(classicalLead, /sun|day/i);
  assert.doesNotMatch(classicalLead, /vulgar|fuck|have sex/i);
  assert.match(modernLead, /vulgar|fuck|have sex/i);
  const shuowen = classical.translations.find((item) => item.label === "說文解字");
  const kangxi = classical.translations.find((item) => item.label === "康熙字典");
  assert.ok(shuowen?.en);
  assert.match(shuowen.en, /full|solid|substantial/i);
  assert.doesNotMatch(shuowen.en, /real, true, honest/i);
  assert.ok(kangxi?.en);
  assert.match(kangxi.en, /emblem|image|figure/i);
  assert.doesNotMatch(kangxi.en, /elephant/i);
});

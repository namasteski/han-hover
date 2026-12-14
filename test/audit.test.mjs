import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditDictionary, auditText, loadPackagedDictionary } from "../scripts/audit-cards.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dict = loadPackagedDictionary();
const tao = readFileSync(path.join(root, "test/fixtures/tao-te-ching.txt"), "utf8");
const analects = readFileSync(path.join(root, "test/fixtures/analects-sample.txt"), "utf8");

test("every character card leads with a real meaning or a fallback", { timeout: 180000 }, () => {
  const report = auditDictionary(dict);
  assert.equal(report.total, 102999);
  assert.equal(report.flags, 0, JSON.stringify(report.samples));
});

test("Tao Te Ching and the Analects sample have no empty or name-only cards", { timeout: 180000 }, () => {
  const chapters = tao.split(/^## /m).filter((part) => /^\d+/.test(part));
  assert.equal(chapters.length, 81);
  const dao = auditText(dict, tao, "tao-te-ching");
  const ru = auditText(dict, analects, "analects-sample");
  assert.equal(dao.flags, 0, JSON.stringify(dao.samples));
  assert.equal(ru.flags, 0, JSON.stringify(ru.samples));
  assert.ok(dao.total > 5000);
});

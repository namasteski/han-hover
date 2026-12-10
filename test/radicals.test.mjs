import assert from "node:assert/strict";
import test from "node:test";
import { RADICAL_CHARS, RADICAL_NAMES, formatRadicalStroke, radicalInfo } from "../src/lib/radicals.js";

test("Kangxi radical table has 214 entries", () => {
  assert.equal(Array.from(RADICAL_CHARS).length, 214);
  assert.equal(RADICAL_NAMES.length, 215);
  assert.equal(radicalInfo(64).char, "手");
  assert.equal(radicalInfo(64).en, "hand");
  assert.match(formatRadicalStroke("64.8"), /radical 64/);
  assert.match(formatRadicalStroke("64.8"), /hand/);
  assert.match(formatRadicalStroke("64.8"), /8 strokes/);
});

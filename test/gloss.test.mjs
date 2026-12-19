import assert from "node:assert/strict";
import test from "node:test";
import { classifySense, edgedByParticle, englishLeadProblem, isModernSense, sensesForMode } from "../src/lib/gloss.js";
import { DEFAULT_MODE, nextMode, normalizeMode } from "../src/lib/mode.js";

test("website names and see-references are not meanings", () => {
  assert.equal(classifySense("Zhihu, Chinese Q&A website modeled on Quora, at zhihu.com"), "proper");
  assert.equal(classifySense("see 愛民區|爱民区[Ai4 min2 Qu1]"), "xref");
  assert.equal(classifySense("surname Min"), "proper");
  assert.equal(classifySense("to know / to be aware".split(" / ")[0]), "real");
  assert.equal(classifySense("Buddha; Buddhism (abbr. for 佛陀[Fo2 tuo2])"), "real");
  assert.equal(englishLeadProblem("see 愛民區"), "xref");
  assert.equal(englishLeadProblem("to love; to be fond of; to like"), "");
});

test("Classical mode drops vulgar and slang senses when a core sense remains", () => {
  const gloss = "(bound form) sun / day / day of the month / (vulgar) to fuck; to have sex with";
  assert.equal(isModernSense("(vulgar) to fuck; to have sex with"), true);
  assert.equal(isModernSense("(slang) cool"), true);
  assert.equal(isModernSense("(coll.) whatever"), true);
  assert.deepEqual(sensesForMode(gloss, "classical"), ["(bound form) sun", "day", "day of the month"]);
  assert.equal(sensesForMode(gloss, "modern").length, 4);
  assert.equal(englishLeadProblem(gloss, "classical"), "modern");
  assert.equal(englishLeadProblem("sun / day / day of the month", "classical"), "");
  assert.equal(DEFAULT_MODE, "classical");
  assert.equal(normalizeMode("nope"), "classical");
  assert.equal(nextMode("classical"), "modern");
});

test("compounds edged by classical particles are marked", () => {
  assert.equal(edgedByParticle("知乎"), true);
  assert.equal(edgedByParticle("愛民"), false);
  assert.equal(edgedByParticle("玄之又玄"), false);
  assert.equal(edgedByParticle("所以"), true);
});

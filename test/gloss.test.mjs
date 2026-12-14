import assert from "node:assert/strict";
import test from "node:test";
import { classifySense, edgedByParticle, englishLeadProblem } from "../src/lib/gloss.js";

test("website names and see-references are not meanings", () => {
  assert.equal(classifySense("Zhihu, Chinese Q&A website modeled on Quora, at zhihu.com"), "proper");
  assert.equal(classifySense("see 愛民區|爱民区[Ai4 min2 Qu1]"), "xref");
  assert.equal(classifySense("surname Min"), "proper");
  assert.equal(classifySense("to know / to be aware".split(" / ")[0]), "real");
  assert.equal(classifySense("Buddha; Buddhism (abbr. for 佛陀[Fo2 tuo2])"), "real");
  assert.equal(englishLeadProblem("see 愛民區"), "xref");
  assert.equal(englishLeadProblem("to love; to be fond of; to like"), "");
});

test("compounds edged by classical particles are marked", () => {
  assert.equal(edgedByParticle("知乎"), true);
  assert.equal(edgedByParticle("愛民"), false);
  assert.equal(edgedByParticle("玄之又玄"), false);
  assert.equal(edgedByParticle("所以"), true);
});

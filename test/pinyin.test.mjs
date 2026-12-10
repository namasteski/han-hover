import assert from "node:assert/strict";
import test from "node:test";
import { convertPinyin, formatGloss } from "../src/lib/pinyin.js";

test("numbered pinyin gains tone marks", () => {
  assert.equal(convertPinyin("ma1"), "mā");
  assert.equal(convertPinyin("ma2"), "má");
  assert.equal(convertPinyin("ma3"), "mǎ");
  assert.equal(convertPinyin("ma4"), "mà");
  assert.equal(convertPinyin("ma5"), "ma");
  assert.equal(convertPinyin("nv3"), "nǚ");
  assert.equal(convertPinyin("lve4"), "lüè");
  assert.equal(convertPinyin("lu:e4"), "lüè");
  assert.equal(convertPinyin("you4"), "yòu");
  assert.equal(convertPinyin("wei2"), "wéi");
  assert.equal(convertPinyin("shui3"), "shuǐ");
  assert.equal(convertPinyin("xiong1"), "xiōng");
  assert.equal(convertPinyin("liu2"), "liú");
  assert.equal(convertPinyin("xuan2 zhi1 you4 xuan2"), "xuán zhī yòu xuán");
  assert.equal(convertPinyin("Lao3 zi3"), "Lǎo zǐ");
});

test("pinyin that already has tone marks is kept", () => {
  assert.equal(convertPinyin("mín"), "mín");
  assert.equal(convertPinyin("hē"), "hē");
  assert.equal(convertPinyin("wǔ"), "wǔ");
});

test("gloss formatting keeps the English and marks readings", () => {
  const gloss = formatGloss("virtue / CL:種|种[zhong3] / see 老子[Lao3 zi3]");
  assert.match(gloss, /virtue/);
  assert.match(gloss, /種/);
  assert.match(gloss, /种/);
  assert.match(gloss, /zhǒng/);
  assert.match(gloss, /Lǎo zǐ/);
});

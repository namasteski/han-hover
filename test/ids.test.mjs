import assert from "node:assert/strict";
import test from "node:test";
import { describeIDS } from "../src/lib/ids.js";

test("splits a left-right description into its parts", () => {
  const described = describeIDS("⿰扌昏", {});
  assert.equal(described.sequence, "⿰扌昏");
  assert.equal(described.plain, "left: 扌, right: 昏");
  assert.equal(described.plain.includes("⿰"), false);
  assert.deepEqual(described.parts, ["扌", "昏"]);
  assert.equal(described.approximate, false);
});

test("expands a numbered BabelStone component", () => {
  const described = describeIDS("⿱{1}一", { 1: "⿱⺈口" });
  assert.ok(described.parts.includes("⺈"));
  assert.ok(described.parts.includes("口"));
  assert.ok(described.parts.includes("一"));
});

test("marks approximate sequences", () => {
  const described = describeIDS("~⿻一乚", {});
  assert.equal(described.approximate, true);
  assert.equal(described.sequence, "⿻一乚");
});

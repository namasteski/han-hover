import assert from "node:assert/strict";
import test from "node:test";
import { cardAcceptsPointer, decideHover, DEFAULT_CLOSE_ON_LEAVE } from "../src/lib/hover-dismiss.js";

const yi = "0:1:22839:4";
const bo = "8:9:25615:12";

test("close on leave is off by default so the card can still be read", () => {
  assert.equal(DEFAULT_CLOSE_ON_LEAVE, false);
  assert.equal(cardAcceptsPointer(false), true);
  assert.equal(cardAcceptsPointer(DEFAULT_CLOSE_ON_LEAVE), true);
});

test("close on leave hides immediately when the pointer leaves the character", () => {
  const decision = decideHover({ closeOnLeave: true, visibleKey: yi, hitKey: "" });
  assert.deepEqual(decision, { type: "hide", immediate: true });
});

test("moving onto the card counts as leaving, because the card does not capture the pointer", () => {
  assert.equal(cardAcceptsPointer(true), false);
  const overCard = decideHover({ closeOnLeave: true, pinned: true, visibleKey: yi, hitKey: "" });
  assert.equal(overCard.type, "hide");
  assert.equal(overCard.immediate, true);
});

test("moving from one character to the next swaps the card instead of closing it", () => {
  const decision = decideHover({ closeOnLeave: true, visibleKey: yi, hitKey: bo });
  assert.deepEqual(decision, { type: "show" });
});

test("staying on the same character keeps the card", () => {
  assert.deepEqual(
    decideHover({ closeOnLeave: true, visibleKey: yi, hitKey: yi }),
    { type: "keep" },
  );
});

test("with the option off, leaving the character waits, and the card can hold the pointer", () => {
  assert.deepEqual(
    decideHover({ closeOnLeave: false, visibleKey: yi, hitKey: "" }),
    { type: "hide", immediate: false },
  );
  assert.deepEqual(
    decideHover({ closeOnLeave: false, pinned: true, visibleKey: yi, hitKey: "" }),
    { type: "stay" },
  );
  assert.deepEqual(
    decideHover({ closeOnLeave: false, visibleKey: yi, hitKey: bo }),
    { type: "show" },
  );
});

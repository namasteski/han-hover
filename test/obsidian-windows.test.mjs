import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import puppeteer from "puppeteer-core";
import { collectOpenWindows, createWindowRegistry, windowFromLeaf } from "../obsidian-plugin/src/windows.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("window registry attaches each window once and cleans up on close or unload", () => {
  const registry = createWindowRegistry();
  const destroyed = [];
  const main = { id: "main" };
  const popout = { id: "popout" };
  registry.attach(main, { destroy() { destroyed.push("main"); } });
  registry.attach(main, { destroy() { destroyed.push("main-again"); } });
  registry.attach(popout, { destroy() { destroyed.push("popout"); } });
  assert.equal(registry.size, 2);
  registry.detach(popout);
  assert.equal(registry.get(popout), null);
  assert.deepEqual(destroyed, ["popout"]);
  registry.clear();
  assert.equal(registry.size, 0);
  assert.deepEqual(destroyed, ["popout", "main"]);
});

test("open windows include the main window and leaves already in a pop-out", () => {
  const main = { id: "main" };
  const popout = { id: "popout" };
  const workspace = {
    iterateAllLeaves(callback) {
      callback({ view: { containerEl: { win: main } } });
      callback({ view: { containerEl: { ownerDocument: { defaultView: popout } } } });
    },
  };
  assert.equal(windowFromLeaf({ view: { containerEl: { win: popout } } }), popout);
  assert.deepEqual(collectOpenWindows(workspace, main), [main, popout]);
});

test("a secondary document can hit-test, render, place, and remove a Han Hover card", { timeout: 30000 }, async () => {
  const bundled = await esbuild.build({
    stdin: {
      contents: `
        export { hitTest, clientRect, keepClearFor } from "./src/lib/hit.js";
        export { renderCard } from "./src/lib/card-render.js";
        export { placePopup } from "./src/lib/place.js";
        export { cardCSS } from "./src/lib/card-css.js";
      `,
      resolveDir: root,
      loader: "js",
    },
    bundle: true,
    format: "iife",
    globalName: "HanHoverTest",
    write: false,
  });

  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || "/usr/local/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  try {
    const main = await browser.newPage();
    await main.setContent("<!DOCTYPE html><p>main window</p>");
    const popout = await browser.newPage();
    await popout.setViewport({ width: 640, height: 480 });
    await popout.setContent(`<!DOCTYPE html>
      <html><body style="margin:40px;font:28px sans-serif">
        <div class="markdown-reading-view"><p id="line">道可道，非常道。</p></div>
      </body></html>`);
    await popout.addScriptTag({ content: bundled.outputFiles[0].text });

    const handle = await popout.$("#line");
    const box = await handle.boundingBox();
    const point = { x: box.x + 10, y: box.y + box.height / 2 };

    const shown = await popout.evaluate(({ x, y }) => {
      const api = window.HanHoverTest;
      const hit = api.hitTest(x, y, document);
      if (!hit) return { hit: null };
      const host = document.createElement("div");
      host.id = "han-hover-root";
      host.style.cssText = "position:fixed;z-index:2147483647;left:0;top:0;display:block;";
      const shadow = host.attachShadow({ mode: "open" });
      const style = document.createElement("style");
      style.textContent = api.cardCSS;
      const card = document.createElement("div");
      card.className = "card";
      shadow.append(style, card);
      document.body.append(host);
      api.renderCard(card, {
        hovered: "道",
        matched: "道",
        pinyin: "dào",
        mode: "classical",
        cedict: [{ pinyin: "dào", gloss: "way / path" }],
        translations: [],
        variants: [],
        sources: [],
      }, { about: {} });
      const rect = api.clientRect(hit.node, hit.start, hit.end);
      const keepClear = api.keepClearFor({ ...hit, rect });
      const placed = api.placePopup({
        keepClear,
        popup: { width: card.offsetWidth || 220, height: card.offsetHeight || 80 },
        viewport: { width: window.innerWidth, height: window.innerHeight },
        margin: 8,
        gap: 8,
      });
      host.style.left = `${placed.left}px`;
      host.style.top = `${placed.top}px`;
      const cardBox = card.getBoundingClientRect();
      return {
        hitChar: String.fromCodePoint(hit.cp),
        text: card.textContent,
        owner: card.ownerDocument === document,
        background: getComputedStyle(card).backgroundColor,
        placed,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        cardBox: { left: cardBox.left, top: cardBox.top, right: cardBox.right, bottom: cardBox.bottom },
        keepClear,
      };
    }, point);

    assert.equal(shown.hitChar, "道");
    assert.match(shown.text, /way \/ path/);
    assert.equal(shown.owner, true);
    assert.notEqual(shown.background, "rgba(0, 0, 0, 0)");
    assert.equal(shown.viewport.width, 640);
    assert.equal(shown.viewport.height, 480);
    assert.ok(shown.placed.left >= 8);
    assert.ok(shown.placed.top >= 8);
    assert.ok(shown.cardBox.right <= shown.viewport.width - 8);
    assert.ok(shown.cardBox.bottom <= shown.viewport.height - 8);
    const overlap = !(
      shown.cardBox.right <= shown.keepClear.left ||
      shown.cardBox.left >= shown.keepClear.right ||
      shown.cardBox.bottom <= shown.keepClear.top ||
      shown.cardBox.top >= shown.keepClear.bottom
    );
    assert.equal(overlap, false);

    await popout.evaluate(() => document.getElementById("han-hover-root")?.remove());
    assert.equal(await popout.evaluate(() => document.getElementById("han-hover-root")), null);
    assert.equal(await main.evaluate(() => document.getElementById("han-hover-root")), null);
  } finally {
    await browser.close();
  }
});

import { createServer } from "node:http";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extension = path.join(root, "dist");
const pageFile = path.join(root, "demo", "chapter14.html");
const shot = process.argv[2] || path.join(root, "docs", "popup-chapter14.png");

const server = createServer((request, response) => {
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(readFileSync(pageFile));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const url = `http://127.0.0.1:${port}/`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/usr/local/bin/google-chrome",
  headless: false,
  userDataDir: mkdtempSync(path.join(tmpdir(), "han-hover-chrome-")),
  args: [
    `--disable-extensions-except=${extension}`,
    `--load-extension=${extension}`,
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--disable-default-apps",
    "--window-size=1280,900",
  ],
  defaultViewport: { width: 1280, height: 900 },
});

try {
  const worker = await browser.waitForTarget(
    (target) => target.type() === "service_worker" && target.url().startsWith("chrome-extension://"),
    { timeout: 20000 },
  );
  const extensionId = new URL(worker.url()).host;
  console.log("extension id", extensionId);

  const page = await browser.newPage();
  page.on("pageerror", (error) => console.log("pageerror", error.message));
  page.on("console", (message) => {
    if (message.type() === "error") console.log("console", message.text());
  });
  await page.goto(url, { waitUntil: "networkidle0" });
  await page.evaluate(() => document.fonts.ready);

  async function hover(selector) {
    const handle = await page.$(selector);
    if (!handle) throw new Error(`missing ${selector}`);
    await handle.evaluate((node) => node.scrollIntoView({ block: "center" }));
    const box = await handle.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    return box;
  }

  await hover("#min");
  await page.waitForFunction(() => {
    const host = document.getElementById("han-hover-root");
    const text = host?.shadowRoot?.textContent || "";
    return text.includes("mín") && /stroke/i.test(text) && text.includes("Original Chinese");
  }, { timeout: 20000 });

  const minPopup = await page.evaluate(() => document.getElementById("han-hover-root").shadowRoot.textContent);
  if (!minPopup.includes("mín") || !minPopup.includes("捪")) throw new Error("chapter 14 popup missing 捪");
  console.log("chapter 14 ok");

  await page.mouse.move(10, 10);
  await page.waitForFunction(() => document.getElementById("han-hover-root").style.display === "none", { timeout: 3000 });
  await hover("#yi");
  await page.waitForFunction(() => {
    const text = document.getElementById("han-hover-root")?.shadowRoot?.textContent || "";
    return /people of the east/i.test(text);
  }, { timeout: 5000 });
  await page.screenshot({ path: shot });
  console.log("screenshot", shot);

  await page.mouse.move(10, 10);
  await page.waitForFunction(() => document.getElementById("han-hover-root").style.display === "none", { timeout: 3000 });

  const title = await page.$("h1 span");
  await title.evaluate((node) => node.scrollIntoView({ block: "center" }));
  const titleBox = await title.boundingBox();
  await page.mouse.move(titleBox.x + titleBox.width / 2, titleBox.y + titleBox.height / 2);
  await page.waitForFunction(() => {
    const text = document.getElementById("han-hover-root")?.shadowRoot?.textContent || "";
    return text.includes("道德");
  }, { timeout: 5000 });
  console.log("span word ok");

  await page.mouse.move(10, 10);
  await page.waitForFunction(() => document.getElementById("han-hover-root").style.display === "none", { timeout: 3000 });
  const ruby = await page.$("ruby");
  await ruby.evaluate((node) => node.scrollIntoView({ block: "center" }));
  const rubyBox = await ruby.boundingBox();
  await page.mouse.move(rubyBox.x + 8, rubyBox.y + rubyBox.height * 0.72);
  await page.waitForFunction(() => {
    const text = document.getElementById("han-hover-root")?.shadowRoot?.textContent || "";
    return text.includes("玄之又玄");
  }, { timeout: 5000 });
  console.log("ruby phrase ok");
} finally {
  await browser.close();
  server.close();
}

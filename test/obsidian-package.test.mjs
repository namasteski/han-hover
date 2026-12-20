import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const zipPath = path.join(root, "release", "han-hover-obsidian.zip");

test("the Obsidian zip is a han-hover plugin folder with the offline dictionary", () => {
  const stat = statSync(zipPath);
  assert.ok(stat.size > 1_000_000, `dictionary zip looks too small: ${stat.size}`);
  const dir = mkdtempSync(path.join(tmpdir(), "han-hover-obsidian-"));
  execFileSync("unzip", ["-q", zipPath, "-d", dir]);
  const plugin = path.join(dir, "han-hover");
  const manifest = JSON.parse(readFileSync(path.join(plugin, "manifest.json"), "utf8"));
  assert.equal(manifest.id, "han-hover");
  assert.equal(manifest.version, "1.2.2");
  assert.equal(manifest.isDesktopOnly, false);
  for (const name of ["main.js", "styles.css", "dict-worker.js", "data/dictionary.json.gz", "DATA-LICENSES.txt"]) {
    assert.ok(statSync(path.join(plugin, name)).size > 0, name);
  }
  const main = readFileSync(path.join(plugin, "main.js"), "utf8");
  assert.match(main, /Turn Han Hover on or off/);
  assert.match(main, /Alt/);
  assert.match(main, /Dictionary mode/);
  assert.match(main, /Close when pointer leaves/);
  assert.match(main, /Switch between Classical and Modern Chinese/);
  assert.match(main, /Classical/);
  assert.match(main, /Modern/);
  assert.match(main, /window-open/);
  assert.match(main, /window-close/);
  assert.doesNotMatch(main, /require\("fs"\)|require\("path"\)|from "fs"/);
});

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { leadProblem, lookup, prepare } from "../src/lib/lookup.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function loadPackagedDictionary(zipPath = path.join(root, "release", "han-hover.zip")) {
  const dir = mkdtempSync(path.join(tmpdir(), "han-hover-audit-"));
  execFileSync("unzip", ["-q", "-o", zipPath, "-d", dir]);
  const file = path.join(dir, "han-hover", "data", "dictionary.json.gz");
  return prepare(JSON.parse(gunzipSync(readFileSync(file))));
}

export function auditDictionary(dict, mode = "classical") {
  const counts = {};
  const samples = [];
  const total = dict.ideographs.length;
  for (let i = 0; i < total; i++) {
    const character = String.fromCodePoint(dict.ideographs[i]);
    const result = lookup(dict, character, 0, "", mode);
    const problem = leadProblem(result);
    if (!problem) continue;
    counts[problem] = (counts[problem] || 0) + 1;
    if (samples.length < 8) samples.push(sample(character, i, result, problem));
  }
  return {
    kind: "characters",
    mode,
    total,
    flags: Object.values(counts).reduce((sum, count) => sum + count, 0),
    counts,
    samples,
  };
}

export function auditText(dict, text, label, mode = "classical") {
  return auditPositions(dict, text, label, mode);
}

function auditPositions(dict, text, label, mode) {
  const chars = Array.from(text);
  const counts = {};
  const samples = [];
  let han = 0;
  for (let index = 0; index < chars.length; index++) {
    if (!/\p{Script=Han}/u.test(chars[index])) continue;
    han += 1;
    const result = lookup(dict, text, index, "", mode);
    const problem = leadProblem(result);
    if (!problem) continue;
    counts[problem] = (counts[problem] || 0) + 1;
    if (samples.length < 8) samples.push(sample(chars[index], index, result, problem));
  }
  return {
    kind: label,
    mode,
    total: han,
    flags: Object.values(counts).reduce((sum, count) => sum + count, 0),
    counts,
    samples,
  };
}

function sample(character, index, result, problem) {
  const lead = result.cedict?.[0]?.gloss || result.unihanDefinition || result.wiktionary || result.variantMeaning?.gloss || "";
  return { character, index, problem, lead: String(lead).slice(0, 120) };
}

function main() {
  const dict = loadPackagedDictionary();
  const tao = readFileSync(path.join(root, "test", "fixtures", "tao-te-ching.txt"), "utf8");
  const analects = readFileSync(path.join(root, "test", "fixtures", "analects-sample.txt"), "utf8");
  const reports = [];
  for (const mode of ["classical", "modern"]) {
    reports.push(
      auditDictionary(dict, mode),
      auditText(dict, tao, "tao-te-ching", mode),
      auditText(dict, analects, "analects-sample", mode),
    );
  }
  const ri = lookup(dict, "日", 0, "", "classical");
  const riLead = ri.cedict?.[0]?.gloss || "";
  const riShuowen = (ri.translations || []).find((item) => item.label === "說文解字")?.en || "";
  const riKangxi = (ri.translations || []).find((item) => item.label === "康熙字典")?.en || "";
  console.log(JSON.stringify({ riLead, riShuowen, riKangxi }, null, 2));
  if (/vulgar|fuck|have sex/i.test(riLead)) {
    console.error("Classical 日 still leads with a vulgar sense");
    process.exitCode = 1;
  }
  if (/elephant/i.test(riKangxi) || /real, true, honest/i.test(riShuowen)) {
    console.error("Classical 日 still has a modern Shuowen or Kangxi substitution");
    process.exitCode = 1;
  }
  console.log(JSON.stringify(reports, null, 2));
  if (reports.some((report) => report.flags)) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

// Which CC-CEDICT senses are safe to show on a character card.
// Proper nouns are recognized the way CC-CEDICT marks them: a capital letter
// on the pinyin, plus glosses that are only names, places, websites, or surnames.
// Cross-references ("see X", "variant of X") are not meanings until resolved.

export const CLASSICAL_PARTICLES = new Set(["乎", "也", "之", "者", "矣", "焉", "哉", "兮", "而", "其", "以", "於", "于"]);

const XREF_RE = /^(?:see|variant of|old variant of|archaic variant of|used in|used as|abbr\. for|abbreviation for|short for)\b/i;
const RESOLVE_RE = /^(see|variant of|old variant of|archaic variant of)\s+(\p{Script=Han}+)/u;

export function splitSenses(gloss) {
  return String(gloss || "")
    .split(/\s*\/\s*/)
    .map((sense) => sense.trim())
    .filter(Boolean);
}

export function classifySense(sense) {
  const raw = String(sense || "").trim();
  if (!raw) return "empty";
  if (XREF_RE.test(raw)) return "xref";
  if (/^surname\b/i.test(raw)) return "proper";
  if (/^CL:/i.test(raw)) return "empty";
  const core = raw.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  if (!core) return "empty";
  if (/^surname\b/i.test(core)) return "proper";
  if (/^(?:to|a|an|the)\b/i.test(core) || /^[a-z(]/.test(core)) return "real";
  if (/^[A-Z]/.test(core)) {
    if (/\b(website|\.com|company|brand|corporation|district|county|city|province|prefecture|township|village|dynasty|emperor|philosopher|founder)\b/i.test(core)) {
      return "proper";
    }
    if (/\b\p{L}+ism\b/iu.test(core)) return "real";
    const clauses = core.split(/\s*;\s*/);
    const nameLike = (clause) => /^[A-Z][\p{L}'’. -]*$/u.test(clause);
    if (clauses.every(nameLike)) return "proper";
    if (/^[A-Z][\p{L}'’.-]*(?:\s+[A-Z][\p{L}'’.-]*)*,/u.test(core)) return "proper";
    return "real";
  }
  return "real";
}

export function xrefTarget(sense) {
  const match = String(sense || "").match(RESOLVE_RE);
  if (!match) return null;
  const kind = /variant/i.test(match[1]) ? "variant" : "see";
  return { kind, target: match[2] };
}

export function realSenses(gloss) {
  return splitSenses(gloss).filter((sense) => classifySense(sense) === "real");
}

export function pinyinIsName(pinyin) {
  return /^[A-Z]/.test(String(pinyin || "").trim());
}

export function edgedByParticle(text) {
  const chars = Array.from(text || "");
  if (chars.length < 2) return false;
  return CLASSICAL_PARTICLES.has(chars[0]) || CLASSICAL_PARTICLES.has(chars[chars.length - 1]);
}

export function isClassicalGloss(gloss) {
  return /\b(classical|literary|archaic|Daoist|Daoism|Confucian)\b/i.test(String(gloss || ""));
}

/** Why a displayed English lead is not a real meaning, or "" if it is fine. */
export function englishLeadProblem(text) {
  const senses = splitSenses(text);
  if (!senses.length) return "empty";
  const kind = classifySense(senses[0]);
  if (kind === "xref") return "xref";
  if (kind === "proper") return "proper";
  if (kind === "empty") return "empty";
  return "";
}

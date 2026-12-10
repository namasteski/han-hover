/** Numbered pinyin (CC-CEDICT) and already-marked pinyin (Unihan) to tone marks. */

const TONE_MARK = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜĀÁǍÀĒÉĚÈĪÍǏÌŌÓǑÒŪÚǓÙǕǗǙǛ]/;

const MARKS = {
  a: "āáǎàa",
  e: "ēéěèe",
  i: "īíǐìi",
  o: "ōóǒòo",
  u: "ūúǔùu",
  ü: "ǖǘǚǜü",
};

function applyTone(vowel, tone) {
  const row = MARKS[vowel];
  if (!row) return vowel;
  const index = tone >= 1 && tone <= 4 ? tone - 1 : 4;
  return row[index];
}

/** Which vowel in a syllable receives the tone mark. */
export function toneVowelIndex(body) {
  const chars = Array.from(body);
  const joined = chars.join("");
  const a = joined.indexOf("a");
  if (a !== -1) return a;
  const e = joined.indexOf("e");
  if (e !== -1) return e;
  const ou = joined.indexOf("ou");
  if (ou !== -1) return ou;
  for (let i = chars.length - 1; i >= 0; i--) {
    if ("iouü".includes(chars[i])) return i;
  }
  return -1;
}

export function convertSyllable(syllable) {
  if (!syllable) return "";
  const raw = String(syllable).trim();
  if (!raw) return "";
  if (TONE_MARK.test(raw)) return raw;
  const capital = /^[A-Z]/.test(raw);
  let body = raw.toLowerCase();
  let tone = 5;
  const numbered = body.match(/^(.*?)([1-5])$/);
  if (numbered) {
    body = numbered[1];
    tone = Number(numbered[2]);
  }
  body = body.replace(/u:/g, "ü").replace(/v/g, "ü");
  const chars = Array.from(body);
  const at = toneVowelIndex(body);
  if (at === -1 || tone === 5 || tone === 0) {
    const plain = chars.join("");
    return capital ? plain.charAt(0).toUpperCase() + plain.slice(1) : plain;
  }
  chars[at] = applyTone(chars[at], tone);
  let out = chars.join("");
  if (capital) out = out.charAt(0).toUpperCase() + out.slice(1);
  return out;
}

/** Convert a space-separated pinyin string. Apostrophes are kept between syllables. */
export function convertPinyin(input) {
  if (!input) return "";
  return String(input)
    .trim()
    .split(/\s+/)
    .map((token) => {
      if (!token.includes("'")) return convertSyllable(token);
      return token
        .split("'")
        .map((part) => convertSyllable(part))
        .join("'");
    })
    .filter(Boolean)
    .join(" ");
}

/**
 * Light display formatting for a CC-CEDICT gloss.
 * The words of the gloss are unchanged. Bracketed pronunciation is shown
 * with tone marks, and traditional|simplified pairs are split for reading.
 */
export function formatGloss(gloss) {
  if (!gloss) return "";
  let text = String(gloss);
  text = text.replace(/(\p{Script=Han}+)\|(\p{Script=Han}+)/gu, "$1 ($2)");
  text = text.replace(/\[([^\]]+)\]/g, (_, inner) => `(${convertPinyin(inner)})`);
  return text;
}

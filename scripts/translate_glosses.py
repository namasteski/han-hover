#!/usr/bin/env python3
"""Turn Shuowen, Kangxi, and Chinese Wiktionary glosses into English.

The English is assembled only from the Chinese wording plus English already
stored for the words it uses (CC-CEDICT, Unihan, English Wiktionary).
Fanqie and 本字 notes are spelled out. Nothing is paraphrased beyond that.
Results are cached and reused when the Chinese text is unchanged.
"""

import gzip
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "data" / "cache"
EXTRA = CACHE / "extra-glosses.json"
CEDICT = CACHE / "cedict.txt.gz"
UNIHAN = CACHE / "unihan" / "Unihan_Readings.txt"
OUT = CACHE / "translations.json"
VERSION = 16

HAN = re.compile(r"[\u3400-\u9fff\U00020000-\U0003ffff]")
FANGIE = re.compile(r"([\u3400-\u9fff\U00020000-\U0002ffff]{2})切")
YIN = re.compile(r"音([\u3400-\u9fff])")
BENZI = re.compile(r"([\u3400-\u9fff\U00020000-\U0002ffff]{1,3})本字")
ANCIENT = re.compile(r"〔古文〕([\u3400-\u9fff\U00020000-\U0002ffff]+)")
BOOK = re.compile(r"【([^】]{1,12})】")

SKIP_SHUOWEN = re.compile(r"^凡.+之屬皆从")
SKIP_WORDS = set("之也者曰而其乃則即亦又與与於于兮焉哉乎的了")


def load_cedict():
    words = {}
    with gzip.open(CEDICT, "rt", encoding="utf-8") as handle:
        for line in handle:
            if not line or line.startswith("#"):
                continue
            match = re.match(r"^(\S+)\s+(\S+)\s+\[[^\]]+\]\s+/(.+)/", line.strip())
            if not match:
                continue
            pinyin = re.search(r"\[([^\]]+)\]", line).group(1).split()[0]
            gloss = " / ".join(part.strip() for part in match.group(3).split("/") if part.strip())
            for key in (match.group(1), match.group(2)):
                words.setdefault(key, [])
                if all(existing[1] != gloss for existing in words[key]):
                    words[key].append((pinyin, gloss))
    return words


def load_mandarin_and_defs():
    mandarin = {}
    defs = {}
    if not UNIHAN.exists():
        return mandarin, defs
    with UNIHAN.open(encoding="utf-8") as handle:
        for line in handle:
            if not line or line.startswith("#"):
                continue
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 3 or not parts[0].startswith("U+"):
                continue
            try:
                char = chr(int(parts[0][2:], 16))
            except ValueError:
                continue
            if parts[1] == "kMandarin":
                mandarin[char] = parts[2].split()[0]
            elif parts[1] == "kDefinition":
                defs[char] = parts[2]
    return mandarin, defs


def bad_sense(chunk):
    low = chunk.lower()
    return (
        low.startswith("surname")
        or low.startswith("abbr")
        or low.startswith("variant of")
        or low.startswith("old variant")
        or low.startswith("see ")
        or "kangxi radical" in low
        or "marks preceding" in low
        or "bound form" == low
        or low.startswith("cl:")
        or low in {"germany", "france", "japan", "america", "german"}
        or low.startswith("german ")
        or "taiwan pr" in low
        or "vulgar" in low
        or low.startswith("to fuck")
        or "classifier" in low
    )


def shorten(gloss, limit=3):
    pieces = []
    for chunk in re.split(r"\s*/\s*|;\s*", gloss):
        chunk = re.sub(r"\s+", " ", chunk).strip(" .")
        chunk = re.sub(r"\[[^\]]*\]", "", chunk).strip()
        chunk = re.sub(r"\([^)]*\)", "", chunk).strip(" ,")
        if not chunk or bad_sense(chunk):
            continue
        if chunk not in pieces:
            pieces.append(chunk)
    return pieces[:limit]


IMAGE_SENSE = re.compile(
    r"\b(emblem|image|figure|symbol|resemblance|resemble)\b",
    re.I,
)
IMAGE_FALLBACK = re.compile(
    r"\b(appearance|shape|phenomenon|portrait|picture)\b",
    re.I,
)

# Shuowen and Kangxi use these characters as definientia. Prefer the
# classical sense already present in Wiktionary, Unihan, or CC-CEDICT.
CLASSICAL_PREFERENCE = {
    "實": re.compile(r"\b(full|solid|substantial|fulfilled|fill)\b", re.I),
    "实": re.compile(r"\b(full|solid|substantial|fulfilled|fill)\b", re.I),
}


def classical_preference(word, senses):
    pattern = CLASSICAL_PREFERENCE.get(word)
    if not pattern:
        return []
    preferred = [sense for sense in senses if pattern.search(sense)]
    return preferred


class Lexicon:
    def __init__(self, cedict, mandarin, defs, wiktionary, wiktionary_all=None):
        self.cedict = cedict
        self.mandarin = mandarin
        self.defs = defs
        self.wiktionary = wiktionary
        self.wiktionary_all = wiktionary_all or {}
        self.classical = False

    def reading(self, char):
        return self.mandarin.get(char, "")

    def ranked(self, word):
        rows = list(self.cedict.get(word, []))
        rows.sort(key=lambda row: (row[0][:1].isupper(), "surname" in row[1].lower()))
        return rows

    def wiki_text(self, word, full=False):
        if len(word) != 1:
            return ""
        key = f"{ord(word):04X}"
        if full:
            return self.wiktionary_all.get(key) or self.wiktionary.get(key) or ""
        return self.wiktionary.get(key) or ""

    def senses(self, word):
        if not word:
            return []
        if self.classical:
            return self.classical_senses(word)
        found = []
        ranked = self.ranked(word)
        if ranked:
            found.extend(shorten(ranked[0][1], limit=4))
        if len(word) == 1:
            definition = self.defs.get(word)
            if definition:
                found.extend(shorten(definition.replace(",", ";")))
            wiki = self.wiki_text(word)
            if wiki:
                found.extend(shorten(wiki))
        return self._dedupe(found, 4)

    def classical_senses(self, word):
        # Keep the ordinary dictionary order, then prefer a classical sense
        # that the dictionaries already record when the first modern gloss
        # would misread a Shuowen or Kangxi definiens.
        found = []
        ranked = self.ranked(word)
        if ranked:
            found.extend(shorten(ranked[0][1], limit=4))
        if len(word) == 1:
            definition = self.defs.get(word)
            if definition:
                found.extend(shorten(definition.replace(",", ";")))
            wiki = self.wiki_text(word, full=True)
            if wiki:
                found.extend(shorten(wiki, limit=8))
        ordered = self._dedupe(found, 8)
        preferred = classical_preference(word, ordered)
        return (preferred or ordered)[:4]

    def image_phrase(self, word="象"):
        pool = shorten(self.wiki_text(word, full=True), limit=12) + self.classical_senses(word)
        pieces = []
        for pattern in (IMAGE_SENSE, IMAGE_FALLBACK):
            for item in pool:
                if pattern.search(item) and item not in pieces:
                    pieces.append(item.split(";")[0].strip())
                if len(pieces) >= 2:
                    break
            if pieces:
                break
        if not pieces:
            return ""
        return pieces[0] if len(pieces) == 1 else f"{pieces[0]} or {pieces[1]}"

    def _dedupe(self, found, limit):
        deduped = []
        seen = set()
        for item in found:
            key = re.sub(r"^to ", "", item.lower())
            if key in seen or bad_sense(item):
                continue
            seen.add(key)
            deduped.append(item)
        return deduped[:limit]

    def short_phrase(self, word):
        pieces = self.senses(word)[:2]
        if not pieces:
            return ""
        return pieces[0] if len(pieces) == 1 else ", ".join(pieces)

    def short_verb(self, word):
        verbs = []
        for _pinyin, gloss in self.ranked(word)[:6]:
            for piece in shorten(gloss, limit=8):
                if piece.lower().startswith("to "):
                    verbs.append(piece)
        for wanted in ("to walk", "to go", "to travel", "to move"):
            for verb in verbs:
                if verb.lower().startswith(wanted):
                    return verb
        if not verbs:
            return ""
        return sorted(verbs, key=len)[0]

    def first_kind(self, word, verb):
        for _pinyin, gloss in self.ranked(word)[:4]:
            for piece in shorten(gloss, limit=4):
                is_verb = piece.lower().startswith("to ")
                if is_verb == verb:
                    return piece
        senses = self.senses(word)
        if not senses:
            return ""
        for piece in senses:
            if piece.lower().startswith("to ") == verb:
                return piece
        return senses[0]

    def phrase(self, word):
        senses = self.senses(word)
        if not senses:
            return ""
        if len(senses) == 1:
            return senses[0]
        return ", ".join(senses[:-1]) + ", or " + senses[-1]


def segment_phrase(text, lexicon):
    chars = list(text)
    index = 0
    pieces = []
    while index < len(chars):
        if chars[index] in SKIP_WORDS or chars[index] in "，、。； ":
            index += 1
            continue
        found = 0
        for length in range(min(8, len(chars) - index), 1, -1):
            word = "".join(chars[index : index + length])
            if any(char in SKIP_WORDS for char in word):
                continue
            gloss = lexicon.short_phrase(word)
            if gloss and han_count(gloss) == 0:
                pieces.append(gloss)
                found = length
                break
        if found:
            index += found
            continue
        gloss = lexicon.short_phrase(chars[index])
        if gloss and han_count(gloss) == 0:
            pieces.append(gloss)
        index += 1
    return pieces


def translate_predicate(body, lexicon):
    body = body.strip(" ，、")
    if not body or SKIP_SHUOWEN.match(body):
        return ""
    if body.startswith("一曰"):
        rest = translate_predicate(body[2:].strip(" ，、"), lexicon)
        return f"also, {rest}" if rest else ""
    if (body.endswith("貌") or body.endswith("皃")) and len(body) <= 4:
        stem = body[:-1]
        gloss = lexicon.short_phrase(stem) or stem
        return f"the appearance of {gloss}"
    if body.endswith("意") and 1 < len(body) <= 4:
        stem = body[:-1]
        gloss = lexicon.short_phrase(stem) or stem
        return f"the idea of {gloss}"
    people = re.fullmatch(r"(.+?)之人", body)
    if people:
        place = lexicon.short_phrase(people.group(1))
        if place and han_count(place) == 0:
            place = re.sub(r"^(the|a|an)\s+", "", place, flags=re.I).split(",")[0].strip()
            return f"people of the {place}"
    emblem = re.fullmatch(r"([\u3400-\u9fff]{1,2})象", body)
    if emblem and body != "象形":
        of = lexicon.short_phrase(emblem.group(1))
        image = lexicon.image_phrase("象")
        if of and image and han_count(of) == 0 and han_count(image) == 0:
            of = re.sub(r"^(the|a|an)\s+", "", of, flags=re.I).split(",")[0].strip()
            return f"{image} of the {of}"
    if body.startswith("象") and len(body) > 1 and body not in {"象形", "象也"}:
        rest = translate_predicate(body[1:], lexicon)
        resemble = ""
        for sense in lexicon.classical_senses("象") + shorten(lexicon.wiki_text("象", full=True), limit=12):
            if re.search(r"\bresembl", sense, re.I):
                resemble = "resembles"
                break
        if rest and resemble and han_count(rest) == 0:
            return f"{resemble} {rest}"
    if body.startswith("所") and len(body) >= 3:
        verb_text = lexicon.short_verb(body[1])
        noun_text = lexicon.first_kind(body[-1], False)
        if verb_text.startswith("to ") and noun_text and not noun_text.lower().startswith("to "):
            return f"the {noun_text} that one {third_person(verb_text[3:])}"
    if len(body) == 1:
        whole = lexicon.phrase(body)
        if whole and han_count(whole) == 0:
            return f"{whole} ({body})"
    whole = lexicon.short_phrase(body)
    if whole and han_count(whole) == 0 and len(body) == 2:
        return whole
    bits = segment_phrase(body, lexicon)
    content = [char for char in body if HAN.match(char) and char not in SKIP_WORDS]
    if not bits or len(bits) < max(1, (len(content) + 1) // 2):
        return ""
    text = ", ".join(bits[:4])
    if han_count(text):
        return ""
    return text + (f" ({body})" if len(body) <= 6 else "")


def shuowen_english(text, lexicon):
    lexicon.classical = True
    meanings = []
    notes = []
    for raw in re.split(r"[。；]", text):
        clause = raw.strip(" ，、")
        if not clause or SKIP_SHUOWEN.match(clause):
            continue
        also = False
        if clause.startswith("一曰"):
            also = True
            clause = clause[2:].strip()
        if clause.endswith("也"):
            body = clause[:-1].strip()
            english = translate_predicate(body, lexicon)
            if english:
                meanings.append(("also, " if also else "") + english)
                continue
        if clause.endswith("聲") and clause.startswith(("从", "從")):
            body = clause[1:-1].strip("，、 ")
            if body:
                phonetic = body[-1]
                graphic = body[:-1].strip("，、 ")
                notes.append(f"Written with {graphic}; {phonetic} gives the sound")
                continue
        both = re.fullmatch(r"[从從](.+?)[从從](.+)", clause)
        if both and "聲" not in clause and "省" not in clause:
            notes.append(f"Written with {both.group(1)} and {both.group(2)}")
            continue
        shortened = re.fullmatch(r"[从從](.+)省", clause)
        if shortened:
            notes.append(f"Abbreviated from {shortened.group(1)}")
            continue
        if clause.startswith("讀若"):
            notes.append(f"Read like {clause[2:].strip()}")
            continue
        if clause.startswith("古文"):
            notes.append(f"Ancient form {clause[2:].strip()}")
            continue
        if clause.startswith("籀文"):
            notes.append(f"Zhou-script form {clause[2:].strip()}")
            continue
        if clause in {"象形", "象形也", "指事", "指事也", "會意", "會意也"}:
            label = {"象形": "a pictograph", "象形也": "a pictograph", "指事": "an indicative graph", "指事也": "an indicative graph", "會意": "a compound of meanings", "會意也": "a compound of meanings"}[clause]
            notes.append(label)
            continue
    if not meanings and not notes:
        return ""
    english = "; ".join(meanings)
    if notes and meanings:
        english = english + ". " + ". ".join(notes[:2])
    elif notes:
        english = ". ".join(notes[:3])
    return tidy(english)


def kangxi_english(text, lexicon, char):
    lexicon.classical = True
    ancient = ANCIENT.search(text)
    work = ANCIENT.sub("", text)
    meanings = []
    pronunciations = []
    notes = []
    if ancient:
        notes.append("ancient forms include " + ancient.group(1))
    for match in BENZI.finditer(work):
        target = match.group(1)
        notes.append(f"original form of {target}")
    pieces = BOOK.split(work)
    # pieces[0] is preamble, then name, body, name, body...
    bodies = []
    if pieces and pieces[0].strip():
        bodies.append(("", pieces[0]))
    for index in range(1, len(pieces), 2):
        name = pieces[index]
        body = pieces[index + 1] if index + 1 < len(pieces) else ""
        bodies.append((name, body))
    for name, body in bodies:
        fanqie = FANGIE.findall(body)
        readings = []
        for spelling in fanqie:
            readings.append(f"fanqie {spelling}切")
        yin_chars = YIN.findall(body)
        for item in yin_chars:
            spoken = lexicon.reading(item)
            readings.append(f"read as {item}" + (f" ({spoken})" if spoken else ""))
        if readings and not re.search(r"也", body):
            label = {"唐韻": "Tangyun", "廣韻": "Guangyun", "集韻": "Jiyun", "韻會": "Yunhui", "正韻": "Zhengyun"}.get(name, "the rime books")
            pronunciations.append(f"{label}: " + "; ".join(readings[:3]))
            continue
        for raw in re.split(r"[。；]", body):
            clause = raw.strip(" ，、")
            clause = FANGIE.sub("", clause)
            clause = re.sub(r"𠀤音.", "", clause)
            clause = re.sub(r"音.", "", clause)
            clause = BENZI.sub("", clause)
            clause = clause.strip(" ，、")
            if not clause or clause in {"又", "亦"}:
                continue
            if clause.endswith("也") or clause.endswith("也") :
                english = translate_predicate(clause[:-1], lexicon)
                if english:
                    prefix = {"說文": "Shuowen", "廣韻": "Guangyun", "玉篇": "Yupian", "爾雅": "Erya", "增韻": "Zengyun"}.get(name, "")
                    meanings.append((prefix + ": " if prefix else "") + english)
                    if len(meanings) >= 3:
                        break
        if len(meanings) >= 3:
            break
    spoken = lexicon.reading(char)
    if pronunciations:
        head = pronunciations[0]
        if spoken and "Pronounced" not in head:
            head = f"Pronounced {spoken}. " + head
        pronunciations[0] = head
    elif spoken and (FANGIE.search(text) or "切" in text):
        pronunciations.append(f"Pronounced {spoken}")
    parts = []
    if meanings:
        parts.append("; ".join(meanings[:3]))
    if notes:
        parts.append(". ".join(notes[:2]))
    if pronunciations and (not meanings or char):
        parts.append(pronunciations[0])
    return tidy(". ".join(part.strip(". ") for part in parts if part))


def wiktionary_zh_english(text, lexicon):
    lexicon.classical = False
    chunks = []
    for part in text.split(" / "):
        part = part.strip()
        if not part or "倉頡" in part or "部件" in part or "部+" in part or "畫，共" in part:
            continue
        chunks.append(part)
    translated = []
    for chunk in chunks[:2]:
        english = translate_modern(chunk, lexicon)
        if english:
            translated.append(english)
    return tidy("; ".join(translated))


def translate_modern(text, lexicon):
    words = segment(text, lexicon)
    if not words:
        return ""
    unknown = sum(1 for kind, _value in words if kind == "raw")
    content = sum(1 for kind, _value in words if kind != "punct")
    if content == 0 or unknown > content / 2:
        return ""
    pieces = [value for kind, value in words if value]
    return tidy(" ".join(pieces))


def segment(text, lexicon):
    output = []
    index = 0
    chars = list(text)
    while index < len(chars):
        char = chars[index]
        if char in "，。；、：,.()（） ":
            output.append(("punct", ""))
            index += 1
            continue
        matched = ""
        gloss = ""
        for length in range(min(6, len(chars) - index), 0, -1):
            word = "".join(chars[index : index + length])
            if length > 1 and word in lexicon.cedict:
                matched = word
                gloss = lexicon.phrase(word)
                break
            if length == 1:
                gloss = lexicon.phrase(word)
                matched = word
        if gloss:
            output.append(("gloss", gloss))
        elif matched:
            output.append(("raw", matched))
        else:
            output.append(("raw", char))
            matched = char
        index += max(1, len(matched))
    return output


def third_person(verb):
    if verb.endswith("y") and len(verb) > 1 and verb[-2] not in "aeiou":
        return verb[:-1] + "ies"
    if verb.endswith(("s", "sh", "ch", "x", "o")):
        return verb + "es"
    return verb + "s"


def tidy(text):
    text = re.sub(r"\s+", " ", text).strip(" ;,.")
    text = text.replace(" ;", ";").replace(" .", ".")
    if not text:
        return ""
    if text[-1] not in ".!?":
        text += "."
    return text[0].upper() + text[1:]


def han_count(text):
    return len(HAN.findall(re.sub(r"\([^)]*\)", "", text)))


def acceptable(english, chinese):
    if not english or len(english) < 8:
        return False
    if han_count(english) > 8:
        return False
    if english.lower().strip(".") == chinese:
        return False
    return True


def cited_partial(text, lexicon):
    bits = []
    for raw in re.split(r"[。；]", text):
        clause = raw.strip(" ，、")
        if not clause.endswith("也") or len(clause) > 6:
            continue
        body = clause[:-1]
        if body.startswith("一曰"):
            body = body[2:]
        gloss = lexicon.short_phrase(body)
        if gloss and han_count(gloss) == 0:
            bits.append(f"{body}: {gloss}")
        if len(bits) >= 4:
            break
    if not bits:
        return ""
    return "Cited words: " + "; ".join(bits) + "."


def translate_all(extra, lexicon, cache):
    output = {"version": VERSION, "sw": {}, "kx": {}, "zw": {}}
    stats = {"sw": [0, 0], "kx": [0, 0], "zw": [0, 0]}
    jobs = (
        ("sw", shuowen_english, False),
        ("kx", None, True),
        ("zw", None, False),
    )
    for bucket, _fn, is_kangxi in jobs:
        for key, chinese in extra[bucket].items():
            cached = cache.get(bucket, {}).get(key)
            if cached and cached.get("zh") == chinese and cached.get("v") == VERSION and "en" in cached:
                output[bucket][key] = cached
                stats[bucket][0] += 1
                if cached.get("en"):
                    stats[bucket][1] += 1
                continue
            if bucket == "sw":
                english = shuowen_english(chinese, lexicon)
            elif is_kangxi:
                english = kangxi_english(chinese, lexicon, chr(int(key, 16)))
            else:
                english = wiktionary_zh_english(chinese, lexicon)
            if not acceptable(english, chinese):
                english = ""
            partial = "" if english else cited_partial(chinese, lexicon)
            output[bucket][key] = {"zh": chinese, "en": english, "partial": partial, "v": VERSION}
            stats[bucket][0] += 1
            if english:
                stats[bucket][1] += 1
    print("translation coverage", {name: {"in": total, "english": kept} for name, (total, kept) in stats.items()})
    return output


def main():
    extra = json.loads(EXTRA.read_text(encoding="utf-8"))
    cedict = load_cedict()
    mandarin, defs = load_mandarin_and_defs()
    lexicon = Lexicon(cedict, mandarin, defs, extra.get("wk", {}), extra.get("wk_all", {}))
    cache = {}
    if OUT.exists():
        try:
            cache = json.loads(OUT.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            cache = {}
    translated = translate_all(extra, lexicon, cache)
    OUT.write_text(json.dumps(translated, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("wrote", OUT, "bytes", OUT.stat().st_size)
    sample_keys = ["636A", "9053", "5FB7", "7384", "7121", "70BA", "640F", "5937", "5E0C", "5FAE", "4E00", "8996", "807D", "65E5", "5BE6", "8C61"]
    for key in sample_keys:
        char = chr(int(key, 16))
        print(f"\n== {char} {key}")
        for bucket in ("sw", "kx", "zw"):
            item = translated[bucket].get(key)
            if not item:
                continue
            print(bucket, item.get("en") or "(chinese only)")
            if item.get("partial"):
                print("  partial:", item["partial"][:160])
            print("  zh:", item["zh"][:80])
    restored = next(
        (key for key, item in translated["sw"].items() if not item.get("en") and len(item.get("zh", "")) > 12),
        "",
    )
    if restored:
        print("\nRESTORED", restored, chr(int(restored, 16)), translated["sw"][restored]["zh"][:80])


if __name__ == "__main__":
    main()

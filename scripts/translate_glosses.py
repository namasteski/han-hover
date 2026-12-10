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
VERSION = 9

HAN = re.compile(r"[\u3400-\u9fff\U00020000-\U0003ffff]")
FANGIE = re.compile(r"([\u3400-\u9fff\U00020000-\U0002ffff]{2})切")
YIN = re.compile(r"音([\u3400-\u9fff])")
BENZI = re.compile(r"([\u3400-\u9fff\U00020000-\U0002ffff]{1,3})本字")
ANCIENT = re.compile(r"〔古文〕([\u3400-\u9fff\U00020000-\U0002ffff]+)")
BOOK = re.compile(r"【([^】]{1,12})】")

SKIP_SHUOWEN = re.compile(r"^凡.+之屬皆从")
STRUCT = re.compile(
    r"^从([\u3400-\u9fff\U00020000-\U0002ffff]+)([\u3400-\u9fff\U00020000-\U0002ffff])聲$"
)


def load_cedict():
    words = {}
    with gzip.open(CEDICT, "rt", encoding="utf-8") as handle:
        for line in handle:
            if not line or line.startswith("#"):
                continue
            match = re.match(r"^(\S+)\s+(\S+)\s+\[[^\]]+\]\s+/(.+)/", line.strip())
            if not match:
                continue
            gloss = " / ".join(part.strip() for part in match.group(3).split("/") if part.strip())
            for key in (match.group(1), match.group(2)):
                words.setdefault(key, [])
                if gloss not in words[key]:
                    words[key].append(gloss)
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
        or low in {"germany", "france", "japan", "america"}
        or "taiwan pr" in low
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


class Lexicon:
    def __init__(self, cedict, mandarin, defs, wiktionary):
        self.cedict = cedict
        self.mandarin = mandarin
        self.defs = defs
        self.wiktionary = wiktionary

    def reading(self, char):
        return self.mandarin.get(char, "")

    def senses(self, word):
        if not word:
            return []
        found = []
        entries = self.cedict.get(word, [])
        if entries:
            found.extend(shorten(entries[0]))
        if len(word) == 1:
            definition = self.defs.get(word)
            if definition:
                found.extend(shorten(definition.replace(",", ";")))
            wiki = self.wiktionary.get(f"{ord(word):04X}")
            if wiki:
                found.extend(shorten(wiki))
        deduped = []
        seen = set()
        for item in found:
            key = re.sub(r"^to ", "", item.lower())
            if key in seen or bad_sense(item):
                continue
            seen.add(key)
            deduped.append(item)
        return deduped[:4]

    def short_verb(self, word):
        verbs = []
        for gloss in self.cedict.get(word, [])[:6]:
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
        for gloss in self.cedict.get(word, [])[:4]:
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
        if any(item.lower().startswith("to ") for item in senses):
            senses = [
                item if item.lower().startswith("to ") or " " in item else f"to {item}"
                for item in senses
            ]
        if len(senses) == 1:
            return senses[0]
        return ", ".join(senses[:-1]) + ", or " + senses[-1]


def translate_predicate(body, lexicon):
    body = body.strip(" ，、")
    if not body or SKIP_SHUOWEN.match(body):
        return ""
    if (body.endswith("貌") or body.endswith("皃")) and len(body) <= 4:
        stem = body[:-1]
        gloss = lexicon.phrase(stem) or stem
        return f"the appearance of {gloss}"
    if body.endswith("意") and 1 < len(body) <= 4:
        stem = body[:-1]
        gloss = lexicon.phrase(stem) or stem
        return f"the idea of {gloss}"
    if body.startswith("所") and len(body) >= 3:
        verb_text = lexicon.short_verb(body[1])
        noun_text = lexicon.first_kind(body[-1], False)
        if verb_text.startswith("to ") and noun_text and not noun_text.lower().startswith("to "):
            return f"the {noun_text} that one {third_person(verb_text[3:])}"
    whole = lexicon.phrase(body)
    if whole and han_count(whole) == 0:
        return f"{whole} ({body})" if len(body) <= 2 else whole
    han_chars = [char for char in body if HAN.match(char)]
    if 2 <= len(han_chars) <= 4 and all(lexicon.senses(char) for char in han_chars):
        verbs = [lexicon.first_kind(char, True) for char in han_chars]
        if all(bit.lower().startswith("to ") and han_count(bit) == 0 for bit in verbs):
            return ", ".join(verbs) + f" ({body})"
        bits = [lexicon.first_kind(char, False) for char in han_chars]
        if bits and all(bit and han_count(bit) == 0 for bit in bits):
            return ", ".join(bits) + f" ({body})"
    return ""


def shuowen_english(text, lexicon):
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
        structural = STRUCT.match(clause)
        if structural:
            graphic = structural.group(1)
            phonetic = structural.group(2)
            notes.append(f"Written with {graphic}; {phonetic} gives the sound")
            continue
        if clause.startswith("从") and "聲" in clause:
            notes.append(f"form note: {clause}")
            continue
        if clause.startswith("讀若"):
            notes.append(f"read like {clause[2:]}")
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
    return len(HAN.findall(text))


def acceptable(english, chinese):
    if not english or len(english) < 8:
        return False
    if han_count(english) > 8:
        return False
    if english.lower().strip(".") == chinese:
        return False
    return True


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
            if cached and cached.get("zh") == chinese and cached.get("v") == VERSION and cached.get("en"):
                output[bucket][key] = {"zh": chinese, "en": cached["en"], "v": VERSION}
                stats[bucket][0] += 1
                stats[bucket][1] += 1
                continue
            if bucket == "sw":
                english = shuowen_english(chinese, lexicon)
            elif is_kangxi:
                english = kangxi_english(chinese, lexicon, chr(int(key, 16)))
            else:
                english = wiktionary_zh_english(chinese, lexicon)
            stats[bucket][0] += 1
            if acceptable(english, chinese):
                output[bucket][key] = {"zh": chinese, "en": english, "v": VERSION}
                stats[bucket][1] += 1
    print("translation coverage", {name: {"in": total, "english": kept} for name, (total, kept) in stats.items()})
    return output


def main():
    extra = json.loads(EXTRA.read_text(encoding="utf-8"))
    cedict = load_cedict()
    mandarin, defs = load_mandarin_and_defs()
    lexicon = Lexicon(cedict, mandarin, defs, extra.get("wk", {}))
    cache = {}
    if OUT.exists():
        try:
            cache = json.loads(OUT.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            cache = {}
    translated = translate_all(extra, lexicon, cache)
    OUT.write_text(json.dumps(translated, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("wrote", OUT, "bytes", OUT.stat().st_size)
    sample_keys = ["636A", "9053", "5FB7", "7384", "7121", "70BA", "640F", "5937", "5E0C", "5FAE", "4E00", "8996", "807D"]
    for key in sample_keys:
        char = chr(int(key, 16))
        print(f"\n== {char} {key}")
        for bucket in ("sw", "kx", "zw"):
            item = translated[bucket].get(key)
            if item:
                print(bucket, item["en"])
                print("  zh:", item["zh"][:80])


if __name__ == "__main__":
    main()

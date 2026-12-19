#!/usr/bin/env python3
"""Build compact gloss maps from Shuowen, Kangxi, and Wiktionary extracts.

The texts are copied from those sources and shortened for the popup.
Nothing is translated or rewritten.
"""

import gzip
import json
import re
import tarfile
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "data" / "cache"
OUT = CACHE / "extra-glosses.json"

BLOCKS = [
    (0x3400, 0x4DBF),
    (0x4E00, 0x9FFF),
    (0xF900, 0xFAFF),
    (0x20000, 0x2A6DF),
    (0x2A700, 0x2B73F),
    (0x2B740, 0x2B81F),
    (0x2B820, 0x2CEAF),
    (0x2CEB0, 0x2EBEF),
    (0x2EBF0, 0x2EE5F),
    (0x2F800, 0x2FA1F),
    (0x30000, 0x3134F),
    (0x31350, 0x323AF),
    (0x323B0, 0x3347F),
]

WORD_RE = re.compile(r'"word": "([^"\\]{1,8})"')
BOILER_EN = re.compile(
    r"^(a |an )?(han|chinese|cjk|cjkv) (character|ideograph)s?\.?$",
    re.I,
)


def is_cjk(cp):
    return any(start <= cp <= end for start, end in BLOCKS)


def one_char(text):
    if not text:
        return ""
    chars = list(str(text).strip())
    if len(chars) != 1:
        return ""
    cp = ord(chars[0])
    if not is_cjk(cp):
        return ""
    return chars[0]


def hex_key(ch):
    return f"{ord(ch):04X}"


def excerpt(text, limit=200):
    text = re.sub(r"\s+", " ", str(text).replace("\u3000", " ")).strip()
    if len(text) <= limit:
        return text
    cut = text[:limit]
    punct = max(cut.rfind("。"), cut.rfind("；"), cut.rfind("，"))
    if punct >= 40:
        return cut[: punct + 1]
    return cut + "…"


def add(store, ch, text, limit=200):
    ch = one_char(ch)
    text = excerpt(text, limit)
    if not ch or len(text) < 2:
        return
    key = hex_key(ch)
    current = store.get(key)
    if current is None:
        store[key] = text
        return
    if text not in current and len(current) < limit:
        joined = excerpt(f"{current} / {text}", limit)
        store[key] = joined


def useful_en(gloss):
    gloss = re.sub(r"\s+", " ", gloss).strip()
    if len(gloss) < 3 or BOILER_EN.match(gloss):
        return ""
    return gloss


def useful_zh(gloss, word):
    gloss = re.sub(r"\s+", " ", gloss).strip()
    if not gloss or gloss == word or len(gloss) < 2:
        return ""
    return gloss


def load_kangxi():
    path = CACHE / "kx_full.xlsx"
    book = openpyxl.load_workbook(path, read_only=True, data_only=True)
    sheet = book[book.sheetnames[0]]
    rows = sheet.iter_rows(values_only=True)
    header = [str(cell).strip() if cell is not None else "" for cell in next(rows)]
    index = {name: i for i, name in enumerate(header)}
    trad_i = index["繁體"]
    simp_i = index["簡體"]
    expl_i = next(i for name, i in index.items() if name.startswith("康熙字典解釋"))
    store = {}
    pending_simp = []
    count = 0
    for row in rows:
        count += 1
        expl = row[expl_i]
        trad = one_char(row[trad_i])
        if trad and expl:
            add(store, trad, expl, 220)
        simp = one_char(row[simp_i]) if simp_i < len(row) else ""
        if simp and trad and simp != trad and expl:
            pending_simp.append((simp, expl))
    for simp, expl in pending_simp:
        key = hex_key(simp)
        if key not in store:
            add(store, simp, expl, 220)
    book.close()
    print(f"Kangxi rows {count}, stored {len(store)}")
    return store


def load_shuowen():
    candidates = [CACHE / "shuowen.tar.gz", Path("/tmp/shuowen.tar.gz")]
    path = next(item for item in candidates if item.exists())
    store = {}
    files = 0
    with tarfile.open(path) as archive:
        for member in archive:
            if not member.isfile() or "/data/" not in member.name or not member.name.endswith(".json"):
                continue
            files += 1
            payload = json.load(archive.extractfile(member))
            add(store, payload.get("wordhead"), payload.get("explanation") or "", 220)
            for variant in payload.get("variants") or []:
                add(store, variant.get("wordhead"), variant.get("explanation") or "", 160)
    print(f"Shuowen files {files}, stored {len(store)}")
    return store


SKIP_TRANSLATION_TAGS = {
    "vulgar", "slang", "colloquial", "Internet", "neologism", "dialectal",
    "offensive", "derogatory", "Cantonese", "Hokkien", "Jin", "Wu", "Xiang",
    "Puxian-Min", "Southern", "classifier",
}


def glosses_from_senses(entry, english, translation=False):
    word = entry.get("word") or ""
    found = []
    for sense in entry.get("senses") or []:
        tags = sense.get("tags") or []
        if "no-gloss" in tags:
            continue
        if translation and any(tag in SKIP_TRANSLATION_TAGS for tag in tags):
            continue
        for gloss in sense.get("glosses") or []:
            cleaned = useful_en(gloss) if english else useful_zh(gloss, word)
            if cleaned and cleaned not in found:
                found.append(cleaned)
    return found


def scan_jsonl(path, english, store, translation_store=None):
    opener = gzip.open if str(path).endswith(".gz") else open
    lines = 0
    kept_lines = 0
    with opener(path, "rt", encoding="utf-8") as handle:
        for line in handle:
            lines += 1
            match = WORD_RE.search(line)
            if not match:
                continue
            word = match.group(1)
            if len(word) != 1 or not is_cjk(ord(word)):
                continue
            if '"glosses"' not in line:
                continue
            try:
                entry = json.loads(line)
            except json.JSONDecodeError:
                continue
            pieces = glosses_from_senses(entry, english)
            if pieces:
                kept_lines += 1
                add(store, word, " / ".join(pieces[:4]), 240 if english else 180)
            if translation_store is not None and english:
                richer = glosses_from_senses(entry, True, translation=True)
                if richer:
                    add(translation_store, word, " / ".join(richer[:12]), 500)
    print(f"{path.name}: lines {lines}, character gloss lines {kept_lines}, stored {len(store)}")


def main():
    kx = load_kangxi()
    sw = load_shuowen()
    wk = {}
    wk_all = {}
    zw = {}
    en_path = CACHE / "en-zh.jsonl"
    zh_path = CACHE / "zh-extract.jsonl.gz"
    if en_path.exists():
        scan_jsonl(en_path, True, wk, wk_all)
    else:
        print("missing", en_path)
    if zh_path.exists():
        scan_jsonl(zh_path, False, zw)
    else:
        print("missing", zh_path)
    for label, store in (("Shuowen", sw), ("Kangxi", kx), ("English Wiktionary", wk), ("Chinese Wiktionary", zw)):
        text = store.get("636A", "")
        print(f"捪 {label}: {text[:180]}")
    print("實 translation senses:", (wk_all.get("5BE6") or "")[:200])
    print("象 translation senses:", (wk_all.get("8C61") or "")[:240])
    payload = {"sw": sw, "kx": kx, "wk": wk, "wk_all": wk_all, "zw": zw}
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("wrote", OUT, "bytes", OUT.stat().st_size)


if __name__ == "__main__":
    main()

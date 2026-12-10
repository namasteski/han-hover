# Han Hover

Han Hover is a Chrome extension. When you rest the mouse on Chinese writing, a small card shows the pronunciation and an English meaning. It works on ordinary web pages, including text split across separate tags, and it works with no internet connection after you install it.

It is built for reading older texts such as the Tao Te Ching, where a character may be rare. Every Chinese character that Unicode has assigned in the current Unihan list produces a card. Common words such as 道德 come from a word dictionary. A character with no dictionary entry still shows a reading, a variant, a component breakdown, or at least its code point and radical.

## Install in Chrome on Windows

1. Download `han-hover.zip`.
2. Right-click the file and choose **Extract All**. Click **Extract**.
3. Open the new folder and check that you can see a file named `manifest.json`. The folder is called `han-hover`.
4. Open Chrome. Click the address bar, type `chrome://extensions`, and press Enter.
5. At the top right, turn **Developer mode** on.
6. Click **Load unpacked**.
7. Select the `han-hover` folder, the one that contains `manifest.json`, and click **Select Folder**.
8. Han Hover appears in the list. If Chrome reports an error, you selected a folder that does not contain `manifest.json`. Open the extracted folder until that file is visible, then try **Load unpacked** again.
9. Click the puzzle-piece icon on the Chrome toolbar, find **Han Hover**, and click the pin.
10. Click the Han Hover icon. The panel says **Hover dictionary is on**. The button turns it off and on again. The toolbar badge reads ON or OFF.

Then open any page with Chinese and rest the mouse on a character. The first character on a page can take a moment while the dictionary loads. After that, moving the mouse is immediate. You can select the text in the card and copy it. Press Esc or move the mouse away to close the card.

The sample page `demo/chapter14.html` is inside the folder. To open a file from your computer, go back to `chrome://extensions`, click **Details** on Han Hover, and turn on **Allow access to file URLs**. Then double-click `demo/chapter14.html`. Pages on the web, such as a chapter of the Tao Te Ching, work without that switch.

![Hovering 捪 in a Mawangdui line from chapter 14. The card shows mín.](docs/popup-chapter14.png)

## What the card shows

- The word or character under the mouse. A word such as 道德 is looked up as a whole, in traditional or simplified characters.
- Pinyin with tone marks, for example mín and dào dé.
- The English meaning.
- The name of the source for that meaning.
- For a few characters, a short note about a Tao Te Ching manuscript, with the books and articles it comes from.

## The character 捪

捪 is U+636A. It is the graph printed for the Mawangdui silk line of Tao Te Ching chapter 14, 捪之而弗得, where the received Wang Bi text has 搏.

Unicode 18 records the reading **mín** and has no English `kDefinition`. English Wiktionary has no entry either. The card therefore leads with an English translation of the Chinese dictionaries:

- **Translation of 說文解字:** to comfort, to console, to stroke, or to pat (撫); also, to imitate, to copy, to trace, or to duplicate (摹). Written with 手; 昏 gives the sound.
- **Translation of 康熙字典:** Original form of 㨉. Pronounced mín. Tangyun: fanqie 武巾切.

The original Chinese stays under **Original Chinese**. The English uses the meanings already recorded for 撫 and 摹. It does not add a sense those records do not have.

## Where the data comes from

The full notices are in `DATA-LICENSES.txt` inside the extension folder.

- **CC-CEDICT**, published by MDBG, license [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The build used the release dated 2026-12-09 (125,565 entries). Headwords, numbered pinyin, and English glosses are unchanged. The card converts numbered pinyin to tone marks. Because the index is adapted from CC-CEDICT, the dictionary data file is shared under the same CC BY-SA license.
- **Unicode Unihan 18.0.0**, [Unicode License](https://www.unicode.org/license.txt). Readings, English `kDefinition` values, variant links, and radical-stroke numbers come from this database.
- **English Wiktionary**, via the kaikki.org wiktextract file for Chinese entries (enwiktionary dump dated 2026-10-01). [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) and the GNU Free Documentation License, the same terms as Wiktionary. Glosses that say only “Han character” are left out. 15,965 characters have an English gloss from this file.
- **Chinese Wiktionary**, via kaikki.org `zh-extract.jsonl.gz` (zhwiktionary dump dated 2026-11-01), under the same CC BY-SA 4.0 and GFDL terms. 19,177 characters have a Chinese gloss. The card uses this when it does not already have a Shuowen or Kangxi quotation and has no English definition.
- **說文解字**, from the [shuowenjiezi/shuowen](https://github.com/shuowenjiezi/shuowen) dataset, Copyright 2019 Shuowen.org, [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). The classical text is in the public domain. 11,037 headwords and variant forms are included.
- **康熙字典**, from Samson Hoi’s [kangxi-dictionary](https://github.com/samsonhoi/kangxi-dictionary) workbook, Copyright (c) 2021 Samson Hoi, MIT License. The Kangxi text is in the public domain. 48,708 characters are included. Long entries are cut at a punctuation mark. The wording is not rewritten.
- **BabelStone IDS**, file dated 2025-06-27, maintained by Andrew West. The file header states that the sequences may be used freely. This package names the source anyway. A sequence describes a regional glyph form. This build prefers the China (G) form, then the Taiwan (T) form, when the file marks one.
- **Tao Te Ching note.** Feng Guanghong, 〈简帛老子参校合注（四）〉, 中国论道网, 1 July 2012. Wang Xi, 〈老子「搏之不得」辨正〉, 《東華漢學》 no. 6 (December 2007), pp. 1–14, citing Gao Ming, 《帛書老子校注》 (Zhonghua Book Company, 1996), and the Mawangdui silk editorial team, 《馬王堆漢墓帛書〈老子〉》 (Wenwu chubanshe, 1976). The Chinese Text Project display of Mawangdui Laozi A shows 昏 in this position; the card says so.

## Coverage

The check walks all 102,999 ideographs that Unihan 18.0.0 lists in the CJK Unified Ideograph blocks (the main block and Extensions A–J) and the CJK compatibility ideograph blocks. Each one returns a card. The count of empty results is 0 (100%).

“Before” is the card when a Chinese quotation could lead. “After” is the card once those quotations are translated into English. A Chinese quotation that could not be translated without guessing no longer leads the card.

| What the card leads with | Before | Before share | After | After share |
| --- | ---: | ---: | ---: | ---: |
| CC-CEDICT | 14,376 | 14.0% | 14,376 | 14.0% |
| Unihan English | 9,897 | 9.6% | 9,897 | 9.6% |
| English Wiktionary | 4,450 | 4.3% | 4,450 | 4.3% |
| Unihan variant | 1,680 | 1.6% | 1,680 | 1.6% |
| English translation of a Chinese gloss | — | — | 17,430 | 16.9% |
| Chinese gloss, untranslated | 34,269 | 33.3% | — | — |
| Component breakdown only | 38,128 | 37.0% | 50,765 | 49.3% |
| Radical and stroke count only | 198 | 0.2% | 4,397 | 4.3% |
| Code point and block name only | 1 | under 0.1% | 4 | under 0.1% |

Cards that lead with English: **47,833 (46.4%)**. Another 37,221 characters show a translation somewhere on the card, including characters that already have CC-CEDICT.

**55,166 characters (53.6%) still have no English definition.** They show their parts in words, such as “left: 扌 (hand), right: 昏 (dusk)”, or a radical, or only the code point. No definition was invented for them. No further openly licensed English dictionary turned up that covers this remainder. It is mostly characters from the CJK extension blocks.

The packaged extension is 12.7 MB.

Character shapes are described in words. The layout marks such as ⿰ are not shown, so a missing font cannot leave a dotted box.

Unihan itself contains an English `kDefinition` for 23,310 characters. When that character is also a CC-CEDICT headword, the card shows the CC-CEDICT gloss. Words of more than one character, such as 道德 and 玄之又玄, are answered from CC-CEDICT and are not part of the single-character counts above.

## Limits

- Chrome does not run this extension on its own pages (`chrome://`), the Chrome Web Store, or the built-in PDF viewer.
- A very rare character may appear as an empty box if Windows has no font for it. The pronunciation and the English text still appear. For characters in the extension blocks, a free font such as Hanazono Mincho covers many of them.
- The BabelStone IDS file covers Unicode 16, through Extension I. Characters added in Extension J can lack a component breakdown and then show the radical, or only the code point.
- An English line is built by substituting the English already on file for each Chinese word in the quotation. A two-character phrase that is not itself a dictionary entry is glossed word by word, so the English can be stiff. Chinese Wiktionary lines that are only stroke counts are skipped. The original sentence stays under Original Chinese.
- An IDS line describes how a source glyph is built. For 捪 the China and Taiwan form in that file is ⿰扌昏. Your font may draw the character differently.
- When two dictionary words of the same length both cover the character under the mouse, the card uses the one that starts further left.
- The manuscript note is a short pointer to published sources. It is not a full critical apparatus, and it appears for 捪, or for 搏 and 摶 only when the surrounding text contains the chapter 14 phrase.

## Rebuild from source

Rebuilding needs Node.js 20 or newer and an internet connection the first time, so the script can download the dictionaries. After that, the downloads stay in `data/cache/`.

```bash
npm install
npm run build
npm test
```

`npm run build` writes a folder named `dist` that Chrome can load, and `release/han-hover.zip`. `npm test` checks the zip: 捪, 道, 道德, 玄之又玄, the Extension B character 𠀀 (U+20000), the compatibility character 侮 (U+FA30, standard form 侮), and the 100% coverage count.

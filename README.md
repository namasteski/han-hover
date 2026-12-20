# Han Hover

Han Hover is a Chrome extension. When you rest the mouse on Chinese writing, a small card shows the pronunciation and an English meaning. It works on ordinary web pages, including text split across separate tags, and it works with no internet connection after you install it.

It is built for reading older texts such as the Tao Te Ching, where a character may be rare. Every Chinese character that Unicode has assigned in the current Unihan list produces a card. Common words such as 道德 come from a word dictionary. A character with no dictionary entry still shows a reading, a variant, a component breakdown, or at least its code point and radical.

## License

This project is licensed under [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/) (CC BY-SA 4.0). The dictionary shipped in the extension is an adaptation of CC-CEDICT and of English and Chinese Wiktionary. Those sources are CC BY-SA 4.0, and ShareAlike requires the adaptation, and this package with it, to stay under CC BY-SA 4.0. Wiktionary is also offered under the GNU Free Documentation License. This project distributes the Wiktionary excerpts under CC BY-SA 4.0, which that dual license allows.

The other sources keep their own terms, which allow them to be included here:

- The 說文解字 dataset is Apache License 2.0. The classical text is in the public domain.
- The 康熙字典 workbook is MIT License. The Kangxi text is in the public domain.
- Unicode Unihan is under the Unicode License v3.
- The BabelStone IDS file header allows use without asking permission.

`DATA-LICENSES.txt` keeps those notices in full. The project license does not replace them.

## Install in Chrome on Windows

1. Download `han-hover.zip`.
2. Right-click the file and choose **Extract All**. Click **Extract**.
3. Open the new folder and check that you can see a file named `manifest.json`. The folder is called `han-hover`.
4. Open Chrome or Brave. Click the address bar, type `chrome://extensions` (in Brave, `brave://extensions`), and press Enter.
5. At the top right, turn **Developer mode** on.
6. Click **Load unpacked**.
7. Select the `han-hover` folder, the one that contains `manifest.json`, and click **Select Folder**.
8. Han Hover appears in the list. If Chrome reports an error, you selected a folder that does not contain `manifest.json`. Open the extracted folder until that file is visible, then try **Load unpacked** again.
9. Click the puzzle-piece icon on the Chrome toolbar, find **Han Hover**, and click the pin.
10. Click the Han Hover icon. The panel says **Hover dictionary is on**. The switch turns it off and on again. The toolbar badge reads ON or OFF.

Then open any page with Chinese and rest the mouse on a character. The first character on a page can take a moment while the dictionary loads. After that, moving the mouse is immediate. You can select the text in the card and copy it. Press Esc or move the mouse away to close the card.

## Install in Obsidian on Windows

Han Hover also runs inside Obsidian. The card is the same one as in the browser: the character under the pointer leads, a real compound can appear on a second line, and the dictionary is stored in the plugin folder so it works offline.

1. Download `han-hover-obsidian.zip`.
2. Right-click the file and choose **Extract All**. Click **Extract**.
3. Open the new folder. You should see a folder named `han-hover`. Inside it, check for `manifest.json`, `main.js`, and `styles.css`.
4. Copy that `han-hover` folder into your vault’s plugin folder. The path looks like `C:\Users\You\Documents\MyVault\.obsidian\plugins\han-hover`. If you do not see `.obsidian`, turn on **Show hidden files** in File Explorer.
5. Open Obsidian. Click the gear icon, then **Community plugins**.
6. Turn **Restricted mode** off. Obsidian asks you to confirm. Restricted mode blocks every community plugin, including ones you installed by hand.
7. Next to **Installed plugins**, find **Han Hover** and turn it on.
8. Open a note that contains Chinese. Rest the pointer on a character in Reading view, or in the editor in Live Preview or Source mode. The first character can take a moment while the dictionary loads. After that, moving the pointer is immediate. The card also appears when the note is opened in a new window.

The status bar says **Han Hover: ON · Classical** or **Han Hover: OFF**. Click it to switch. In **Settings → Han Hover**, **Dictionary mode** chooses Classical or Modern and saves at once. The command **Switch between Classical and Modern Chinese** does the same. **Enable Han Hover** turns the card on or off. **Close when pointer leaves** keeps the card open for copying, or closes it as soon as the pointer leaves.

**Alt+Z** turns Han Hover on or off. **Alt+X** turns close-on-leave on or off. Change them in **Settings → Hotkeys** if you want different keys. A short note at the bottom of the note says **Close on leave: on** or **Close on leave: off** when that shortcut is used.

The plugin does not need an internet connection. The dictionary file sits next to `main.js`.

## Turn it on and off

The toolbar badge reads ON or OFF. Click the icon for the switch. Turning it off hides the card on every open tab.

The card stays open when the pointer leaves a character, so you can move onto it and copy the text. That is the default. Tick **Close when pointer leaves** and the card closes at once, including when the pointer moves onto the card. In that mode the card does not take the pointer, and its text cannot be selected. Moving to the next character still replaces the card. The choice is saved with the other settings and applies to every open tab.

The toolbar panel has a **Chinese** control with **Classical** and **Modern**. Classical is the default. It keeps older senses, such as sun and day for 日, and it leaves out modern slang when a core sense is also on record. Modern shows the ordinary dictionary, including slang, and folds the Shuowen and Kangxi translations under **Classical dictionaries**.

**Toggle on/off** is **Alt+Z**. **Close-on-leave shortcut** is **Alt+X**. Both fields work the same way: click the field, then press the keys you want. A valid combination is saved at once. Press Esc to keep the shortcut already saved. Press Backspace to remove it. A bare letter, or Shift by itself, is refused because it would interrupt typing. Shortcuts Chrome, Brave, and Windows already use are refused too. Ctrl+T says it is used by the browser for a new tab. The two Han Hover shortcuts cannot be the same keys: the panel says that combination is already your other shortcut.

If websites often use the keys, for example Ctrl+B for bold text, the combination is still saved, and the panel notes: “Ctrl+B is saved. Websites often use Ctrl+B (bold text), so Han Hover will take it over on every page.”

A browser does not tell an extension every shortcut used by other extensions or by other Windows programs. This check covers the browser, Windows, and common website shortcuts.

Both actions are also browser commands, so they still work while the address bar is focused. In Brave, open `brave://extensions/shortcuts`. The suggested keys there are Alt+Z and Alt+X. If a saved shortcut and its browser command are the same keys, one press changes that setting once. Pressing Alt+X shows a short note on the page: “Close on leave: on” or “Close on leave: off”. The checkbox in the toolbar matches it. An earlier default of Alt+Shift+H or Alt+Shift+J is moved to Alt+Z or Alt+X. A shortcut you chose yourself stays as you left it.

The sample page `demo/chapter14.html` is inside the folder. To open a file from your computer, go back to `chrome://extensions`, click **Details** on Han Hover, and turn on **Allow access to file URLs**. Then double-click `demo/chapter14.html`. Pages on the web, such as a chapter of the Tao Te Ching, work without that switch.

![Hovering 捪 in a Mawangdui line from chapter 14. The card shows mín.](docs/popup-chapter14.png)

## What the card shows

- The character under the mouse, with its own pronunciation and English meaning. A useful compound such as 道德 can appear on a second line, as “In 道德: …”. A website name, a place, or a bare “see …” cross-reference does not replace that meaning.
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

The full notices are in `DATA-LICENSES.txt` at the root of this repository and inside the extension folder.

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

“Before” is the previous build, where a Chinese gloss that could not be turned into English was dropped. “After” keeps that gloss.

| What the card leads with | Before | Before share | After | After share |
| --- | ---: | ---: | ---: | ---: |
| CC-CEDICT | 14,376 | 14.0% | 14,376 | 14.0% |
| Unihan English | 9,897 | 9.6% | 9,897 | 9.6% |
| English Wiktionary | 4,450 | 4.3% | 4,450 | 4.3% |
| Unihan variant | 1,680 | 1.6% | 1,680 | 1.6% |
| English translation of a Chinese gloss | 17,430 | 16.9% | 18,278 | 17.7% |
| Original Chinese gloss, when no English translation exists | — | — | 15,991 | 15.5% |
| Component breakdown only | 50,765 | 49.3% | 38,128 | 37.0% |
| Radical and stroke count only | 4,397 | 4.3% | 198 | 0.2% |
| Code point and block name only | 4 | under 0.1% | 1 | under 0.1% |

Cards that lead with English: **48,681 (47.3%)**, up from 47,833 (46.4%). Another 15,991 lead with the original Chinese gloss, labeled with Shuowen, Kangxi, or Chinese Wiktionary, plus any cited-word English that is reliable. Component-only cards are back to 38,128, the same set as before the translations were added.

**38,327 characters (37.2%) still have no dictionary gloss at all.** They show their parts in words, such as “left: 扌 (hand), right: 昏 (dusk)”, or a radical, or only the code point. No definition was invented for them.

The packaged extension is 15,092,979 bytes (14.4 MB). The Obsidian plugin package is `han-hover-obsidian.zip`.

Character shapes are described in words. The layout marks such as ⿰ are not shown, so a missing font cannot leave a dotted box.

Unihan itself contains an English `kDefinition` for 23,310 characters. When that character is also a CC-CEDICT headword, the card shows the CC-CEDICT gloss. Words of more than one character, such as 道德 and 玄之又玄, are answered from CC-CEDICT and are not part of the single-character counts above.

## Limits

- Chrome and Brave do not run this extension on their own pages (`chrome://`, `brave://`), the Chrome Web Store, or the built-in PDF viewer. The on/off shortcut still changes the setting; the card appears again on an ordinary page.
- A very rare character may appear as an empty box if Windows has no font for it. The pronunciation and the English text still appear. For characters in the extension blocks, a free font such as Hanazono Mincho covers many of them.
- The BabelStone IDS file covers Unicode 16, through Extension I. Characters added in Extension J can lack a component breakdown and then show the radical, or only the code point.
- An English line is built only from dictionary entries and fixed templates. Phrases use the longest matching word in CC-CEDICT or Wiktionary. Function words such as 之, 也, 者, and 曰 are skipped, and stock Shuowen formulas (从 X Y聲, 一曰, 讀若, 古文, 籀文, 從某省) use a fixed English sentence. Classical translations prefer the older dictionary senses: 實 in 日，實也 is “full; substantial”, and 君象 is an emblem of the sovereign, not an elephant. A phrase that is still not a dictionary entry is glossed word by word, so the English can be stiff. 微’s 隱行 comes out as “secret, hidden, row, line” because 行’s common dictionary sense is “row.” Chinese Wiktionary lines that are only stroke counts are skipped. A quotation with no reliable English is kept in the original Chinese. The original sentence also stays under Original Chinese when an English line exists.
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

export function renderCard(card, result, dict) {
  const nodes = [];
  const head = el("div", "head");
  head.append(el("span", "word", result.hovered || result.matched || ""));
  if (result.pinyin) head.append(el("span", "py", result.pinyin));
  nodes.push(head);
  if (result.mode === "modern") nodes.push(el("p", "mode", "Modern Chinese"));
  else if (result.mode === "classical") nodes.push(el("p", "mode", "Classical Chinese"));
  if (result.xrefNote) nodes.push(el("p", "alt", result.xrefNote));
  if (result.alternateForm) nodes.push(el("p", "alt", result.alternateForm));
  if (result.compound?.text && result.compound.gloss) {
    nodes.push(el("p", "compound", `In ${result.compound.text}: ${result.compound.gloss}`));
  }

  const seenPinyin = new Set();
  for (const item of result.cedict || []) {
    const gloss = el("p", "gloss");
    if (item.pinyin && !seenPinyin.has(item.pinyin) && result.cedict.length > 1) {
      seenPinyin.add(item.pinyin);
      gloss.append(el("span", "read", item.pinyin));
    }
    gloss.append(document.createTextNode(item.gloss));
    nodes.push(gloss);
  }

  if (result.unihanDefinition) {
    const block = el("div", "unihan");
    block.append(el("span", "label", "Unihan definition"));
    block.append(el("div", "", result.unihanDefinition));
    nodes.push(block);
  }
  if (result.wiktionary) {
    const block = el("div", "unihan");
    block.append(el("span", "label", "English Wiktionary"));
    block.append(el("div", "", result.wiktionary));
    nodes.push(block);
  }
  if (result.otherReadings) nodes.push(el("p", "extra", result.otherReadings));
  if (result.indexes) nodes.push(el("p", "indexes", result.indexes));

  if (result.variantMeaning) {
    const block = el("div", "variant");
    const relation = result.variantMeaning.spoof ? "Lookalike form" : variantLabel(result.variantMeaning.kind);
    block.append(el("span", "label", relation));
    const py = result.variantMeaning.pinyin ? ` (${result.variantMeaning.pinyin})` : "";
    block.append(el("div", "", `${result.variantMeaning.char}${py} — ${result.variantMeaning.gloss}`));
    nodes.push(block);
  }
  for (const item of result.variants || []) {
    if (result.variantMeaning && item.char === result.variantMeaning.char) continue;
    const py = item.pinyin ? ` (${item.pinyin})` : "";
    const def = item.definition ? ` — ${item.definition}` : "";
    nodes.push(el("p", "alt", `${item.relation}: ${item.char}${py}${def}`));
  }

  const translationNodes = [];
  for (const item of result.translations || []) {
    const block = el("div", "unihan");
    if (item.en) {
      block.append(el("span", "label", `Translation of ${item.label}`));
      block.append(el("div", "def", item.en));
      const details = el("details", "original");
      details.append(el("summary", "", "Original Chinese"), el("p", "", item.zh));
      block.append(details);
    } else {
      block.append(el("span", "label", item.label));
      block.append(el("div", "def", item.zh));
      if (item.partial) block.append(el("p", "alt", item.partial));
    }
    translationNodes.push(block);
  }
  if (result.mode === "modern" && translationNodes.length) {
    const wrap = el("details", "classical");
    wrap.append(el("summary", "", "Classical dictionaries"));
    wrap.append(...translationNodes);
    nodes.push(wrap);
  } else {
    nodes.push(...translationNodes);
  }

  if (result.ids?.plain) {
    const block = el("div", "ids");
    block.append(el("span", "label", result.ids.approximate ? "Approximate parts" : "Parts"));
    block.append(el("div", "", result.ids.plain));
    nodes.push(block);
  }

  if (result.fallbackNote) nodes.push(el("p", "fallback", result.fallbackNote));
  if (result.meta) nodes.push(el("p", "meta", result.meta));
  const about = dict.about || {};
  const licence = [about.cedict, about.unihan, about.wk, about.classical, about.ids].filter(Boolean).join(" · ");
  const sourceLine = result.sources?.length ? result.sources.join(" · ") : "";
  if (sourceLine || licence) {
    const details = el("details", "sources");
    details.append(el("summary", "", "Sources"));
    if (sourceLine) details.append(el("p", "source", sourceLine));
    if (licence) details.append(el("p", "footer", licence));
    nodes.push(details);
  }

  if (result.note) {
    const note = el("div", "note");
    note.append(el("h2", "", result.note.title));
    note.append(el("p", "", result.note.text));
    note.append(el("p", "cite", result.note.source));
    nodes.push(note);
  }

  card.replaceChildren(...nodes);
}


function variantLabel(kind) {
  const labels = {
    compat: "Standard form",
    trad: "Traditional form",
    simp: "Simplified form",
    z: "Z-variant",
    sem: "Semantic variant",
    ssem: "Specialized semantic variant",
    jold: "Historical Japanese form",
    jnew: "Modern Japanese form",
    spoof: "Lookalike form",
  };
  return labels[kind] || "Variant";
}

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function paragraph(text, className) {
  return el("p", className, text);
}


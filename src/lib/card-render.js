export function renderCard(card, result, dict) {
  const doc = card?.ownerDocument || document;
  const nodes = [];
  const head = el("div", "head", "", doc);
  head.append(el("span", "word", result.hovered || result.matched || "", doc));
  if (result.pinyin) head.append(el("span", "py", result.pinyin, doc));
  nodes.push(head);
  if (result.mode === "modern") nodes.push(el("p", "mode", "Modern Chinese", doc));
  else if (result.mode === "classical") nodes.push(el("p", "mode", "Classical Chinese", doc));
  if (result.xrefNote) nodes.push(el("p", "alt", result.xrefNote, doc));
  if (result.alternateForm) nodes.push(el("p", "alt", result.alternateForm, doc));
  if (result.compound?.text && result.compound.gloss) {
    nodes.push(el("p", "compound", `In ${result.compound.text}: ${result.compound.gloss}`, doc));
  }

  const seenPinyin = new Set();
  for (const item of result.cedict || []) {
    const gloss = el("p", "gloss", "", doc);
    if (item.pinyin && !seenPinyin.has(item.pinyin) && result.cedict.length > 1) {
      seenPinyin.add(item.pinyin);
      gloss.append(el("span", "read", item.pinyin, doc));
    }
    gloss.append(doc.createTextNode(item.gloss));
    nodes.push(gloss);
  }

  if (result.unihanDefinition) {
    const block = el("div", "unihan", "", doc);
    block.append(el("span", "label", "Unihan definition", doc));
    block.append(el("div", "", result.unihanDefinition, doc));
    nodes.push(block);
  }
  if (result.wiktionary) {
    const block = el("div", "unihan", "", doc);
    block.append(el("span", "label", "English Wiktionary", doc));
    block.append(el("div", "", result.wiktionary, doc));
    nodes.push(block);
  }
  if (result.otherReadings) nodes.push(el("p", "extra", result.otherReadings, doc));
  if (result.indexes) nodes.push(el("p", "indexes", result.indexes, doc));

  if (result.variantMeaning) {
    const block = el("div", "variant", "", doc);
    const relation = result.variantMeaning.spoof ? "Lookalike form" : variantLabel(result.variantMeaning.kind);
    block.append(el("span", "label", relation, doc));
    const py = result.variantMeaning.pinyin ? ` (${result.variantMeaning.pinyin})` : "";
    block.append(el("div", "", `${result.variantMeaning.char}${py} — ${result.variantMeaning.gloss}`, doc));
    nodes.push(block);
  }
  for (const item of result.variants || []) {
    if (result.variantMeaning && item.char === result.variantMeaning.char) continue;
    const py = item.pinyin ? ` (${item.pinyin})` : "";
    const def = item.definition ? ` — ${item.definition}` : "";
    nodes.push(el("p", "alt", `${item.relation}: ${item.char}${py}${def}`, doc));
  }

  const translationNodes = [];
  for (const item of result.translations || []) {
    const block = el("div", "unihan", "", doc);
    if (item.en) {
      block.append(el("span", "label", `Translation of ${item.label}`, doc));
      block.append(el("div", "def", item.en, doc));
      const details = el("details", "original", "", doc);
      details.append(el("summary", "", "Original Chinese", doc), el("p", "", item.zh, doc));
      block.append(details);
    } else {
      block.append(el("span", "label", item.label, doc));
      block.append(el("div", "def", item.zh, doc));
      if (item.partial) block.append(el("p", "alt", item.partial, doc));
    }
    translationNodes.push(block);
  }
  if (result.mode === "modern" && translationNodes.length) {
    const wrap = el("details", "classical", "", doc);
    wrap.append(el("summary", "", "Classical dictionaries", doc));
    wrap.append(...translationNodes);
    nodes.push(wrap);
  } else {
    nodes.push(...translationNodes);
  }

  if (result.ids?.plain) {
    const block = el("div", "ids", "", doc);
    block.append(el("span", "label", result.ids.approximate ? "Approximate parts" : "Parts", doc));
    block.append(el("div", "", result.ids.plain, doc));
    nodes.push(block);
  }

  if (result.fallbackNote) nodes.push(el("p", "fallback", result.fallbackNote, doc));
  if (result.meta) nodes.push(el("p", "meta", result.meta, doc));
  const about = dict.about || {};
  const licence = [about.cedict, about.unihan, about.wk, about.classical, about.ids].filter(Boolean).join(" · ");
  const sourceLine = result.sources?.length ? result.sources.join(" · ") : "";
  if (sourceLine || licence) {
    const details = el("details", "sources", "", doc);
    details.append(el("summary", "", "Sources", doc));
    if (sourceLine) details.append(el("p", "source", sourceLine, doc));
    if (licence) details.append(el("p", "footer", licence, doc));
    nodes.push(details);
  }

  if (result.note) {
    const note = el("div", "note", "", doc);
    note.append(el("h2", "", result.note.title, doc));
    note.append(el("p", "", result.note.text, doc));
    note.append(el("p", "cite", result.note.source, doc));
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

export function el(tag, className, text, doc = document) {
  const node = (doc || document).createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function paragraph(text, className, doc = document) {
  return el("p", className, text, doc);
}


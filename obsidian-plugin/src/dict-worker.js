import { lookup, prepare } from "../../src/lib/lookup.js";

let dict = null;

self.onmessage = async (event) => {
  const message = event.data || {};
  if (message.type === "load") {
    try {
      const stream = new Blob([message.buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
      const text = await new Response(stream).text();
      dict = prepare(JSON.parse(text));
      self.postMessage({ type: "ready", about: dict.about || {}, maxLen: dict.maxLen || 8 });
    } catch (error) {
      self.postMessage({ type: "error", message: error instanceof Error ? error.message : String(error) });
    }
    return;
  }
  if (message.type !== "lookup") return;
  if (!dict) {
    self.postMessage({ type: "result", id: message.id, error: "The dictionary is not loaded yet." });
    return;
  }
  try {
    const result = lookup(dict, message.text, message.index, message.nearby || "", message.mode || "classical");
    self.postMessage({
      type: "result",
      id: message.id,
      result,
      about: dict.about || {},
      maxLen: dict.maxLen || 8,
    });
  } catch (error) {
    self.postMessage({ type: "result", id: message.id, error: error instanceof Error ? error.message : String(error) });
  }
};

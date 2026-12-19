export const cardCSS = `
:host { all: initial; }
.card {
  box-sizing: border-box;
  width: max-content;
  max-width: 380px;
  padding: 12px 14px 10px;
  background: #fffdf8;
  color: #1c1915;
  border: 1px solid #e4d7c3;
  border-radius: 12px;
  box-shadow: 0 10px 32px rgba(50, 32, 8, 0.18);
  font-family: "Segoe UI", "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "WenQuanYi Micro Hei", "Droid Sans Fallback", sans-serif;
  font-size: 15px;
  line-height: 1.45;
  pointer-events: auto;
  user-select: text;
  max-height: min(70vh, 460px);
  overflow: auto;
}
.head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}
.word {
  font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "WenQuanYi Micro Hei", "Droid Sans Fallback", "SimSun", "Songti SC", PMingLiU, serif;
  font-size: 32px;
  line-height: 1.15;
}
.py {
  color: #9a3412;
  font-size: 18px;
  font-weight: 650;
}
.alt, .extra, .indexes, .fallback, .meta, .source, .footer {
  margin: 6px 0 0;
}
.alt { color: #444; }
.gloss {
  margin: 8px 0 0;
}
.gloss .read {
  color: #9a3412;
  font-weight: 650;
  margin-right: 6px;
}
.unihan, .variant, .ids {
  margin-top: 8px;
}
.label {
  display: block;
  font-size: 11px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #7a7166;
  margin-bottom: 2px;
}
.part { margin: 2px 0; }
.part b { font-weight: 650; margin-right: 6px; }
.note {
  margin-top: 10px;
  padding: 8px 10px;
  background: #f6f0e4;
  border-radius: 8px;
  max-height: 150px;
  overflow: auto;
}
details.original { margin-top: 4px; color: #6f675d; font-size: 13px; }
details.original summary { cursor: pointer; }
.note h2 {
  margin: 0 0 4px;
  font-size: 13px;
  font-weight: 700;
}
.note p { margin: 0; }
.note .cite { margin-top: 6px; color: #5e564c; font-size: 12px; }
.fallback { color: #3f3a34; }
.compound { margin: 8px 0 0; color: #444; }
.mode { margin: 4px 0 0; color: #7a7166; font-size: 12px; }
details.classical { margin-top: 8px; }
details.classical summary { cursor: pointer; color: #6f675d; font-size: 12px; }
.meta, .source, .footer, .indexes { color: #6f675d; font-size: 12px; }
details.sources { margin-top: 8px; color: #6f675d; font-size: 12px; }
details.sources summary { cursor: pointer; }
.loading { font-size: 14px; color: #3f3a34; }
`;

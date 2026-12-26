import { detect, recommend } from "./engine.js";

/* Turns a table (header row first) into columns, rows and suggested settings */
export function buildDataset(table, name, isSample) {
  table = table.filter((r) => r.some((v) => String(v ?? "").trim() !== ""));
  if (table.length < 2) throw new Error("The file needs a header row and at least one data row.");
  const width = table.reduce((m, r) => Math.max(m, r.length), 0);
  const seen = {};
  const names = Array.from({ length: width }, (_, i) => {
    let n = String(table[0][i] ?? "").trim() || `Column ${i + 1}`;
    while (seen[n]) n += "_" + ++seen[n];
    seen[n] = 1;
    return n;
  });
  const rows = table.slice(1).map((r) => names.map((_, i) => r[i] ?? ""));
  const cols = names.map((n, i) => ({ name: n, i, ...detect(n, rows.map((r) => r[i])) }));
  const cfg = { dedupe: true, unifyCase: true, outlier: "keep", col: {} };
  for (const c of cols) {
    const rec = recommend(c, rows.map((r) => r[c.i]));
    cfg.col[c.name] = { keep: c.type !== "empty", missing: rec.missing, why: rec.why };
  }
  return { raw: { name, cols, rows, isSample }, cfg };
}

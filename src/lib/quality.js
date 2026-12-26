import { isMiss, toDate, toNum } from "../engine.js";

/* Score out of 100 from completeness (40%), validity, uniqueness and consistency (20% each) */
export function quality(cols, rows) {
  let cells = 0, missing = 0, typed = 0, invalid = 0, labels = 0, variants = 0;
  cols.forEach((c, j) => {
    const spellings = new Map();
    for (const r of rows) {
      const v = r[j];
      cells++;
      if (isMiss(v)) { missing++; continue; }
      if (c.type === "number") { typed++; if (toNum(v) === null) invalid++; }
      if (c.type === "date") { typed++; if (!toDate(v, c.monthFirst)) invalid++; }
      if (c.type === "category") {
        labels++;
        const s = String(v), key = s.trim().replace(/\s+/g, " ").toLowerCase();
        if (!spellings.has(key)) spellings.set(key, new Map());
        spellings.get(key).set(s, (spellings.get(key).get(s) || 0) + 1);
      }
    }
    for (const group of spellings.values()) {
      const counts = [...group.values()];
      variants += counts.reduce((a, b) => a + b, 0) - counts.reduce((a, b) => Math.max(a, b), 0);
    }
  });
  const duplicates = rows.length - new Set(rows.map((r) => JSON.stringify([...r]))).size;
  const part = (bad, total) => (total ? 1 - bad / total : 1);
  const parts = {
    Completeness: part(missing, cells), Validity: part(invalid, typed),
    Uniqueness: part(duplicates, rows.length), Consistency: part(variants, labels),
  };
  const score = 40 * parts.Completeness + 20 * (parts.Validity + parts.Uniqueness + parts.Consistency);
  return { score: Math.round(score), parts, missing, invalid, duplicates, variants };
}
/* raw rows limited to the columns that are kept, so before and after are comparable */
export const rawView = (raw, cols) => raw.rows.map((r) => cols.map((c) => r[c.i]));

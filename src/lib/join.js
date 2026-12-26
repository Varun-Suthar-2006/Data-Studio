/* Adds columns from a second table. Only the first match per key is used, so rows are never multiplied. */
export function joinTables(main, other, mainKey, otherKey, keepUnmatched) {
  const norm = (v) => String(v ?? "").trim().toLowerCase();
  const head = main.cols.map((c) => c.name);
  const k = main.cols.findIndex((c) => c.name === mainKey);
  const o = other.cols.findIndex((c) => c.name === otherKey);
  const lookup = new Map();
  let repeated = 0;
  for (const r of other.rows) {
    const key = norm(r[o]);
    if (!key) continue;
    if (lookup.has(key)) repeated++;
    else lookup.set(key, r);
  }
  const extra = other.cols.map((c, i) => i).filter((i) => i !== o);
  const names = extra.map((i) => {
    let n = other.cols[i].name;
    while (head.includes(n)) n += " (file 2)";
    return n;
  });
  let matched = 0;
  const rows = [];
  for (const r of main.rows) {
    const hit = lookup.get(norm(r[k]));
    if (hit) matched++;
    if (hit || keepUnmatched) rows.push([...r, ...extra.map((i) => (hit ? hit[i] : ""))]);
  }
  return { table: [[...head, ...names], ...rows], matched, total: main.rows.length, repeated };
}

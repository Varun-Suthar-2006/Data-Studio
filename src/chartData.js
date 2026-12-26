export const CALCS = { sum: "Total", mean: "Average", count: "Count", min: "Minimum", max: "Maximum" };

function reduce(values, calc) {
  if (calc === "count") return values.length;
  if (!values.length) return null;
  if (calc === "min") return values.reduce((a, b) => Math.min(a, b));
  if (calc === "max") return values.reduce((a, b) => Math.max(a, b));
  const total = values.reduce((a, b) => a + b, 0);
  return calc === "mean" ? total / values.length : total;
}

/* Groups rows by column x and calculates each y column. */
export function groupRows(data, { x, ys, calc, sort, limit }) {
  const isDate = data.cols[x].type === "date";
  const byMonth = isDate && new Set(data.rows.map((r) => r[x])).size > 45;
  const groups = new Map();
  for (const r of data.rows) {
    if (r[x] === null) continue;
    const key = byMonth ? r[x].slice(0, 7) : r[x];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const out = [...groups].map(([label, rows]) => ({
    label,
    values: (calc === "count" ? [null] : ys).map((y) => reduce(calc === "count" ? rows : rows.map((r) => r[y]).filter((v) => v !== null), calc)),
  }));
  const byLabel = (a, b) => (typeof a.label === "number" ? a.label - b.label : String(a.label).localeCompare(String(b.label)));
  out.sort(sort === "label" ? byLabel : (a, b) => (sort === "asc" ? 1 : -1) * ((a.values[0] ?? 0) - (b.values[0] ?? 0)));
  if (!limit) return out;
  /* dates keep the latest periods, everything else keeps the first after sorting */
  return isDate && sort === "label" ? out.slice(-limit) : out.slice(0, limit);
}

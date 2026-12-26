/* Straight-line trend over monthly values. A simple estimate with no seasonality. */
export function monthly(data, dateCol, valueCol, calc) {
  const groups = new Map();
  for (const r of data.rows) {
    if (r[dateCol] === null || r[valueCol] === null) continue;
    const m = r[dateCol].slice(0, 7);
    const g = groups.get(m) || [0, 0];
    g[0] += r[valueCol]; g[1]++;
    groups.set(m, g);
  }
  const keys = [...groups.keys()].sort();
  if (!keys.length) return [];
  const out = [];
  for (let m = keys[0]; m <= keys[keys.length - 1]; m = nextMonth(m)) {
    const g = groups.get(m);
    out.push({ month: m, value: g ? (calc === "mean" ? g[0] / g[1] : g[0]) : calc === "mean" ? null : 0 });
  }
  return out;
}
export function nextMonth(m) {
  const [y, mo] = m.split("-").map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
}
export function forecast(series, ahead) {
  const points = series.map((p, i) => [i, p.value]).filter((p) => p[1] !== null);
  const n = points.length;
  if (n < 4) return null;
  const mx = points.reduce((a, p) => a + p[0], 0) / n, my = points.reduce((a, p) => a + p[1], 0) / n;
  const slope = points.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / points.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
  const at = (i) => my + slope * (i - mx);
  const error = points.reduce((a, p) => a + Math.abs(p[1] - at(p[0])), 0) / n;
  const positive = points.every((p) => p[1] >= 0);
  /* with two full years, adjust each future month by how that calendar month usually differs from the line */
  const season = new Map();
  if (n >= 24) for (const [i, v] of points) { const k = series[i].month.slice(5); const s = season.get(k) || [0, 0]; s[0] += v - at(i); s[1]++; season.set(k, s); }
  let month = series[series.length - 1].month;
  const future = Array.from({ length: ahead }, (_, k) => {
    month = nextMonth(month);
    const s = season.get(month.slice(5));
    const v = at(series.length + k) + (s ? s[0] / s[1] : 0);
    return { month, value: positive ? Math.max(0, v) : v };
  });
  return { future, slope, error, seasonal: season.size > 0 };
}

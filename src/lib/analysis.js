import { aggregate, bounds, columns, correlations, stats } from "../engine.js";
import { fmt } from "../format.js";

export function findingsFor(data) {
  const { num, cat } = columns(data);
  const nm = (j) => data.cols[j].name;
  const out = [];
  num.forEach((j) => {
    const st = stats(data.rows.map((r) => r[j]));
    if (!st) return;
    const b = bounds(st, "iqr");
    if (b) {
      const n = data.rows.filter((r) => r[j] !== null && (r[j] < b[0] || r[j] > b[1])).length;
      if (n) out.push(`${nm(j)} has ${n} possible outlier(s). Check whether they are errors or real.`);
    }
    if (Math.abs(st.skew) > 1) out.push(`${nm(j)} is skewed, so report its median (${fmt(st.median)}) with the mean.`);
  });
  cat.forEach((j) => {
    const top = aggregate(data.rows, j, j, "count", false)[0];
    if (top) out.push(`Most common ${nm(j)}: ${top[0]} (${Math.round((top[1] / data.rows.length) * 100)}% of rows).`);
  });
  correlations(data).filter((c) => Math.abs(c.r) >= 0.5).slice(0, 4).forEach((c) =>
    out.push(`${nm(c.a)} and ${nm(c.b)} move ${c.r > 0 ? "together" : "in opposite directions"} (r = ${c.r.toFixed(2)}). This does not prove cause.`));
  return out;
}

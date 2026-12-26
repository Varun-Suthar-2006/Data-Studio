import { columns, stats } from "../engine.js";
import { CALCS } from "../chartData.js";

export function kpisFor(data, additiveNot) {
  const { num } = columns(data);
  const ratios = (data.measures ?? []).flatMap((m) => {
    const total = (name) => { const j = data.cols.findIndex((c) => c.name === name); return j < 0 ? null : data.rows.reduce((a, r) => a + (r[j] ?? 0), 0); };
    const top = total(m.top), bottom = total(m.bottom);
    return top === null || bottom === null ? [] : [[m.name, bottom ? (top / bottom) * (m.percent ? 100 : 1) : null]];
  });
  return [["Rows", data.rows.length], ...num.map((j) => {
    const calc = additiveNot.test(data.cols[j].name) ? "mean" : "sum";
    const s = stats(data.rows.map((r) => r[j]));
    return [`${CALCS[calc]} ${data.cols[j].name}`, s ? s[calc] : null];
  }), ...ratios];
}

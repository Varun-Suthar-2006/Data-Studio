import { aggregate, columns, stats, suggest } from "../engine.js";
import { CALCS, groupRows } from "../chartData.js";
export { kpisFor } from "./kpis.js";
import { fmt } from "../format.js";

export const COLORS = ["#2a78d6", "#1baf7a", "#eda100", "#008300", "#4a3aa7", "#e34948", "#e87ba4", "#eb6834"];
export const newId = () => Math.random().toString(36).slice(2, 10);

export function suggestedCharts(data) {
  return suggest(data).map((p) => {
    const isDate = data.cols[p.x].type === "date";
    return { id: newId(), type: p.type, x: data.cols[p.x].name, ys: [data.cols[p.y].name], calc: p.agg === "none" ? "sum" : p.agg,
      sort: isDate ? "label" : "desc", limit: isDate ? 0 : 12, title: "", color: COLORS[0], wide: false };
  });
}
export function chartTitle(c) {
  if (c.title) return c.title;
  if (c.type === "histogram") return `Distribution of ${c.x}`;
  if (c.type === "scatter") return `${c.ys[0]} vs ${c.x}`;
  return `${c.calc === "count" ? "Count of rows" : `${CALCS[c.calc]} ${c.ys.join(" and ")}`} by ${c.x}`;
}
export function usable(data, c) {
  const names = data.cols.map((x) => x.name);
  return [c.x, ...(c.calc === "count" || c.type === "histogram" ? [] : c.ys)].every((n) => names.includes(n));
}

/* Returns a Chart.js config plus pick(), which gives the rows behind a clicked mark */
export function chartConfig(data, chart) {
  const at = (name) => data.cols.findIndex((c) => c.name === name);
  const x = at(chart.x);
  const ys = chart.ys.map(at);
  const color = chart.color || COLORS[0];
  const options = { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { display: false } } };

  if (chart.type === "scatter") {
    const all = data.rows.filter((r) => r[x] !== null && r[ys[0]] !== null);
    const step = Math.ceil(all.length / 1500) || 1;
    const points = all.filter((_, k) => k % step === 0);
    options.scales = { x: { title: { display: true, text: chart.x } }, y: { title: { display: true, text: chart.ys[0] } } };
    return { type: "scatter", options, data: { datasets: [{ data: points.map((r) => ({ x: r[x], y: r[ys[0]] })), backgroundColor: color }] },
      pick: (i) => ({ label: `${chart.x} ${fmt(points[i][x])}, ${chart.ys[0]} ${fmt(points[i][ys[0]])}`, rows: all.filter((r) => r[x] === points[i][x] && r[ys[0]] === points[i][ys[0]]) }) };
  }
  if (chart.type === "histogram") {
    const a = data.rows.map((r) => r[x]).filter((v) => v !== null);
    const s = stats(a);
    let labels = [], values = [], bins = [];
    if (s) {
      const n = s.max > s.min ? Math.min(20, Math.ceil(Math.log2(a.length)) + 1) : 1;
      const w = (s.max - s.min) / n || 1;
      const binOf = (v) => Math.min(n - 1, Math.floor((v - s.min) / w));
      values = Array(n).fill(0);
      bins = values.map((_, k) => k);
      a.forEach((v) => values[binOf(v)]++);
      labels = bins.map((k) => `${fmt(Math.round(s.min + k * w))}–${fmt(Math.round(s.min + (k + 1) * w))}`);
      bins = { binOf };
    }
    return { type: "bar", options, data: { labels, datasets: [{ data: values, backgroundColor: color }] },
      pick: (i) => ({ label: `${chart.x} ${labels[i]}`, rows: data.rows.filter((r) => r[x] !== null && bins.binOf(r[x]) === i) }) };
  }

  const groups = groupRows(data, { x, ys, calc: chart.calc, sort: chart.sort, limit: chart.limit });
  const byMonth = data.cols[x].type === "date" && new Set(data.rows.map((r) => r[x])).size > 45;
  const round = chart.type === "pie" || chart.type === "doughnut";
  const line = chart.type === "line" || chart.type === "area";
  const names = chart.calc === "count" ? ["Count"] : chart.ys;
  const datasets = (round ? names.slice(0, 1) : names).map((label, k) => {
    const c = k === 0 ? color : COLORS[(COLORS.indexOf(color) + k + 1) % COLORS.length];
    return { label, data: groups.map((g) => g.values[k]), backgroundColor: round ? COLORS : chart.type === "area" ? c + "55" : c,
      borderColor: line ? c : undefined, borderWidth: line ? 2 : 0, fill: chart.type === "area", tension: 0.2 };
  });
  if (round) options.plugins.legend = { display: true, position: "right" };
  else if (datasets.length > 1) options.plugins.legend = { display: true };
  if (chart.type === "hbar") options.indexAxis = "y";
  return { type: round ? chart.type : line ? "line" : "bar", options, data: { labels: groups.map((g) => g.label), datasets },
    pick: (i) => ({ label: `${chart.x}: ${groups[i].label}`, rows: data.rows.filter((r) => r[x] !== null && (byMonth ? r[x].slice(0, 7) : r[x]) === groups[i].label) }) };
}
export { aggregate };

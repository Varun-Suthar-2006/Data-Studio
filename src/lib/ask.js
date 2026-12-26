import { ADDITIVE_NOT, columns } from "../engine.js";
import { CALCS, groupRows } from "../chartData.js";
import { fmt } from "../format.js";

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/* whole-word match that also accepts simple plurals: city/cities, unit/units */
function mentions(question, name) {
  const n = String(name).toLowerCase();
  const forms = [n, n + "s", n + "es", n.replace(/y$/, "ies"), n.replace(/s$/, "")];
  return forms.some((f) => f.length > 1 && new RegExp(`(^|[^\\p{L}\\p{N}])${escape(f)}($|[^\\p{L}\\p{N}])`, "u").test(question));
}

/* Keyword-based question answering. It does not understand free language. */
export function ask(data, text) {
  const q = text.toLowerCase();
  const { num, cat, date } = columns(data);
  const name = (j) => data.cols[j].name;

  /* "in Pune" style filters */
  const filters = [];
  cat.forEach((j) => {
    const values = [...new Set(data.rows.map((r) => r[j]).filter((v) => v !== null))];
    const hit = values.filter((v) => mentions(q, v));
    if (hit.length) filters.push({ j, values: hit });
  });
  const rows = data.rows.filter((r) => filters.every((f) => f.values.includes(r[f.j])));
  const where = filters.length ? ` where ${filters.map((f) => `${name(f.j)} is ${f.values.join(" or ")}`).join(" and ")}` : "";

  const value = num.find((j) => mentions(q, name(j)));
  let group = [...cat, ...date].find((j) => mentions(q, name(j)));
  if (group === undefined && /month|trend|over time/.test(q)) group = date[0];
  const highest = /highest|top|most|max|best|largest/.test(q);
  const lowest = /lowest|least|min|worst|smallest|bottom/.test(q);
  const calc = /average|mean|avg/.test(q) ? "mean" : /how many|count|number of/.test(q) ? "count"
    : /total|sum/.test(q) ? "sum" : value !== undefined && ADDITIVE_NOT.test(name(value)) ? "mean" : "sum";

  if (value === undefined && calc !== "count") return null;
  if (!rows.length) return { answer: `No rows${where}.` };
  const measure = calc === "count" ? "count of rows" : `${CALCS[calc].toLowerCase()} ${name(value)}`;

  if (group === undefined) {
    if ((highest || lowest) && !/total|sum|average|mean/.test(q)) {
      const v = rows.map((r) => r[value]).filter((x) => x !== null).reduce((a, b) => (lowest ? Math.min(a, b) : Math.max(a, b)));
      return { answer: `The ${lowest ? "lowest" : "highest"} ${name(value)}${where} is ${fmt(v)}.` };
    }
    const nums = calc === "count" ? rows : rows.map((r) => r[value]).filter((x) => x !== null);
    const total = calc === "count" ? nums.length : nums.reduce((a, b) => a + b, 0) / (calc === "mean" ? nums.length || 1 : 1);
    return { answer: `The ${measure}${where} is ${fmt(total)}.` };
  }

  const isMonth = data.cols[group].type === "date";
  const found = groupRows({ cols: data.cols, rows }, { x: group, ys: [value ?? group], calc, sort: isMonth && !highest && !lowest ? "label" : lowest ? "asc" : "desc", limit: 0 })
    .filter((g) => g.values[0] !== null);
  if (!found.length) return { answer: "There are no values to calculate." };
  const best = found[0];
  return {
    answer: highest || lowest
      ? `${best.label} has the ${lowest ? "lowest" : "highest"} ${measure}${where}: ${fmt(best.values[0])}.`
      : `Here is the ${measure} by ${name(group)}${where}.`,
    head: [name(group), measure],
    rows: found.map((g) => [g.label, g.values[0]]),
    chart: { type: isMonth ? "line" : "bar", x: name(group), ys: [name(value ?? group)], calc, sort: isMonth ? "label" : "desc", limit: isMonth ? 0 : 12 },
  };
}

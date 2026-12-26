import { columns } from "../engine.js";
export function applyFilters(data, filters) {
  const { cat, date } = columns(data);
  const d = date[0];
  const active = cat.map((j) => [j, filters.values[data.cols[j].name]]).filter(([, v]) => v);
  const rows = data.rows.filter((r) =>
    active.every(([j, v]) => r[j] === v) &&
    (d === undefined || ((!filters.from || (r[d] !== null && r[d] >= filters.from)) && (!filters.to || (r[d] !== null && r[d] <= filters.to)))));
  const text = [...active.map(([j, v]) => `${data.cols[j].name} = ${v}`),
    d !== undefined && filters.from && `from ${filters.from}`, d !== undefined && filters.to && `to ${filters.to}`].filter(Boolean).join(", ");
  return { data: { ...data, rows }, text };
}

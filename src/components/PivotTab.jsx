import { useState } from "react";
import { columns } from "../engine.js";
import { CALCS, groupRows } from "../chartData.js";
import { downloadCsv } from "../lib/files.js";
import DataTable from "./DataTable.jsx";

export default function PivotTab({ data }) {
  const { num, cat, date } = columns(data);
  const names = data.cols.map((c) => c.name);
  const numbers = num.map((j) => names[j]);
  const groups = [...cat, ...date].map((j) => names[j]);
  const [form, setForm] = useState({ row: "", col: "", value: "", calc: "sum" });
  const row = names.includes(form.row) ? form.row : groups[0] ?? names[0];
  const col = groups.includes(form.col) && form.col !== row ? form.col : "";
  const value = numbers.includes(form.value) ? form.value : numbers[0];
  const calc = value === undefined ? "count" : form.calc;
  const x = names.indexOf(row), y = value === undefined ? x : names.indexOf(value);

  const run = (rows) => groupRows({ cols: data.cols, rows }, { x, ys: [y], calc, sort: "label", limit: 0 });
  const c = names.indexOf(col);
  const across = col ? [...new Set(data.rows.map((r) => r[c]).filter((v) => v !== null))].sort().slice(0, 30) : [];
  const cells = across.map((v) => new Map(run(data.rows.filter((r) => r[c] === v)).map((g) => [g.label, g.values[0]])));
  const head = [row, ...across.map(String), col ? "All" : `${CALCS[calc]}${calc === "count" ? "" : " " + value}`];
  const table = run(data.rows).map((g) => [g.label, ...cells.map((m) => m.get(g.label) ?? null), g.values[0]]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="card">
      <div className="row">
        <label className="opt">Rows<select value={row} onChange={set("row")}>{names.map((n) => <option key={n}>{n}</option>)}</select></label>
        <label className="opt">Columns<select value={col} onChange={set("col")}><option value="">None</option>{groups.filter((n) => n !== row).map((n) => <option key={n}>{n}</option>)}</select></label>
        <label className="opt">Value<select value={value ?? ""} onChange={set("value")}>{numbers.map((n) => <option key={n}>{n}</option>)}</select></label>
        <label className="opt">Calculation<select value={calc} onChange={set("calc")}>{Object.entries(CALCS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
        <button onClick={() => downloadCsv(head, table, "pivot_table.csv")}>Download CSV</button>
      </div>
      <DataTable head={head} rows={table} />
    </div>
  );
}

import { useMemo, useRef, useState } from "react";
import { ADDITIVE_NOT, columns } from "../engine.js";
import { CALCS } from "../chartData.js";
import { fmt } from "../format.js";
import { COLORS, kpisFor, newId, suggestedCharts, usable } from "../lib/charts.js";
import { applyFilters } from "../lib/filters.js";
import ChartCard from "./ChartCard.jsx";
import DataTable from "./DataTable.jsx";

const TYPES = { bar: "Column", hbar: "Horizontal bar", line: "Line", area: "Area", pie: "Pie", doughnut: "Doughnut", scatter: "Scatter", histogram: "Histogram" };

export default function DashboardTab({ data: all, theme, charts, filters, onCharts, onFilters, targets, onTargets, pages, onPages }) {
  const { data } = useMemo(() => applyFilters(all, filters), [all, filters]);
  const { num, cat, date } = columns(all);
  const names = all.cols.map((c) => c.name);
  const numberNames = num.map((j) => names[j]);
  const [form, setForm] = useState({ type: "bar", x: "", y: "", y2: "", calc: "sum", sort: "desc", limit: 12 });
  const [error, setError] = useState("");
  const [drill, setDrill] = useState(null);
  const dragged = useRef(null);
  const [current, setCurrent] = useState(pages[0]);
  const [cross, setCross] = useState(false);
  const page = pages.includes(current) ? current : pages[0];
  const pageOf = (c) => (pages.includes(c.page) ? c.page : pages[0]);

  const x = names.includes(form.x) ? form.x : names[cat[0] ?? 0];
  const y = names.includes(form.y) ? form.y : numberNames[0] ?? names[0];
  const y2 = numberNames.includes(form.y2) ? form.y2 : "";
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const visible = charts.filter((c) => usable(all, c) && pageOf(c) === page);

  function move(id, targetId) {
    if (!id || !targetId || id === targetId) return;
    const list = [...charts];
    const from = list.findIndex((c) => c.id === id), to = list.findIndex((c) => c.id === targetId);
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item);
    onCharts(list);
  }
  function addChart(e) {
    e.preventDefault();
    const kind = (n) => all.cols[names.indexOf(n)].type;
    const { type, calc } = form;
    const problem =
      type === "scatter" && (kind(x) !== "number" || kind(y) !== "number") ? "Scatter needs two number columns."
      : type === "histogram" && kind(x) !== "number" ? "Histogram needs a number column under Group by."
      : !["scatter", "histogram"].includes(type) && calc !== "count" && kind(y) !== "number" ? "Choose a number column as the value, or use Count."
      : "";
    setError(problem);
    if (problem) return;
    const isDate = kind(x) === "date";
    const ys = y2 && y2 !== y && calc !== "count" && !["pie", "doughnut", "scatter", "histogram"].includes(type) ? [y, y2] : [y];
    onCharts([...charts, { id: newId(), type, x, ys, calc, sort: isDate ? "label" : form.sort, limit: Number(form.limit), color: COLORS[0], title: "", wide: false, page }]);
  }
  const options = (list) => list.map((n) => <option key={n}>{n}</option>);
  const active = filters.from || filters.to || Object.values(filters.values).some(Boolean);

  return (
    <>
      <div className="card">
        <h2>Filters</h2>
        <div className="row">
          {date.length > 0 && ["from", "to"].map((k) => (
            <label className="opt" key={k}>{names[date[0]]} {k}
              <input type="date" value={filters[k] ?? ""} onChange={(e) => onFilters({ ...filters, [k]: e.target.value })} />
            </label>
          ))}
          {cat.map((j) => (
            <label className="opt" key={names[j]}>{names[j]}
              <select value={filters.values[names[j]] ?? ""} onChange={(e) => onFilters({ ...filters, values: { ...filters.values, [names[j]]: e.target.value } })}>
                <option value="">All</option>
                {[...new Set(all.rows.map((r) => r[j]).filter((v) => v !== null))].sort().map((v) => <option key={v}>{v}</option>)}
              </select>
            </label>
          ))}
          <button disabled={!active} onClick={() => onFilters({ values: {} })}>Clear filters</button>
        </div>
      </div>
      <div className="kpis">
        {kpisFor(data, ADDITIVE_NOT).map(([label, value]) => (
          <div className="kpi" key={label}>
            <span className="muted">{label}</span><b>{fmt(value)}</b>
            {targets[label] > 0 && value !== null && (
              <>
                <meter min="0" max={targets[label]} low={targets[label] * 0.7} high={targets[label]} optimum={targets[label]} value={Math.max(0, value)} />
                <small className="muted">{Math.round((value / targets[label]) * 100)}% of target</small>
              </>
            )}
          </div>
        ))}
      </div>
      <details className="card">
        <summary>KPI targets</summary>
        <div className="fields">
          {kpisFor(all, ADDITIVE_NOT).map(([label]) => (
            <label className="opt" key={label}>{label}
              <input type="number" min="0" key={targets[label] ?? ""} defaultValue={targets[label] ?? ""} onBlur={(e) => Number(e.target.value) !== (targets[label] ?? 0) && onTargets({ ...targets, [label]: Number(e.target.value) })} />
            </label>
          ))}
        </div>
      </details>
      <details className="card">
        <summary>Create your chart</summary>
        <form className="row" onSubmit={addChart}>
          <label className="opt">Chart type<select value={form.type} onChange={set("type")}>{Object.entries(TYPES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          <label className="opt">Group by (X)<select value={x} onChange={set("x")}>{options(names)}</select></label>
          <label className="opt">Value (Y)<select value={y} onChange={set("y")}>{options(names)}</select></label>
          <label className="opt">Compare with<select value={y2} onChange={set("y2")}><option value="">None</option>{options(numberNames)}</select></label>
          <label className="opt">Calculation<select value={form.calc} onChange={set("calc")}>{Object.entries(CALCS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          <label className="opt">Sort<select value={form.sort} onChange={set("sort")}><option value="desc">High to low</option><option value="asc">Low to high</option><option value="label">By name</option></select></label>
          <label className="opt">Show<select value={form.limit} onChange={set("limit")}><option value="5">5 groups</option><option value="12">12 groups</option><option value="30">30 groups</option><option value="0">All groups</option></select></label>
          <button className="primary">Create chart</button>
        </form>
        <p className="warn" role="status">{error}</p>
      </details>
      <div className="row pages">
        {pages.map((p) => <button key={p} className={p === page ? "primary" : ""} onClick={() => setCurrent(p)}>{p}</button>)}
        <button onClick={() => { let n = pages.length + 1; while (pages.includes(`Page ${n}`)) n++; onPages({ pages: [...pages, `Page ${n}`] }); setCurrent(`Page ${n}`); }}>+ Page</button>
        {pages.length > 1 && <button onClick={() => { onPages({ pages: pages.filter((p) => p !== page), charts: charts.filter((c) => pageOf(c) !== page) }); setCurrent(pages[0]); }}>Delete this page</button>}
        <label><input type="checkbox" checked={cross} onChange={(e) => setCross(e.target.checked)} /> Click filters the dashboard</label>
      </div>
      <p className="muted">{cross ? "Click a category bar or slice to filter every chart. Use Clear filters to reset." : "Click a bar, slice or point to see its rows. Drag the dots to reorder charts."}</p>
      {drill && (
        <div className="card drill">
          <div className="row between"><h2>{drill.label} ({drill.rows.length} rows)</h2><button onClick={() => setDrill(null)}>Close</button></div>
          <DataTable head={names} rows={drill.rows} />
        </div>
      )}
      <div className="grid">
        {visible.map((c, i) => (
          <ChartCard key={c.id} data={data} chart={c} theme={theme}
            onUpdate={(patch) => onCharts(charts.map((d) => (d.id === c.id ? { ...d, ...patch } : d)))}
            onRemove={() => onCharts(charts.filter((d) => d.id !== c.id))}
            onMove={(step) => move(c.id, visible[i + step]?.id)}
            onDrag={() => (dragged.current = c.id)}
            onDropOn={() => { move(dragged.current, c.id); dragged.current = null; }}
            pages={pages} page={page}
            onDrill={(d) => {
              const column = cat.map((j) => names[j]).find((n) => n === c.x);
              if (cross && column && d.rows.length) { onFilters({ ...filters, values: { ...filters.values, [column]: d.rows[0][names.indexOf(column)] } }); return; }
              setDrill(d); window.scrollTo({ top: 0, behavior: "smooth" });
            }} />
        ))}
      </div>
      <p><button onClick={() => onCharts([...charts.filter((c) => pageOf(c) !== page), ...suggestedCharts(all).map((c) => ({ ...c, page }))])}>Replace with suggested charts</button></p>
    </>
  );
}

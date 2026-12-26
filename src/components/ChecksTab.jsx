import { useState } from "react";
import { RULE_OPS, anomalies, runRules } from "../lib/checks.js";

export default function ChecksTab({ data, rules, onRules }) {
  const names = data.cols.map((c) => c.name);
  const [form, setForm] = useState({ column: "", op: "filled", value: "" });
  const column = names.includes(form.column) ? form.column : names[0];
  const needsValue = ["min", "max", "in"].includes(form.op);
  const results = runRules(data, rules);
  const unusual = anomalies(data);

  return (
    <>
      <form className="card" onSubmit={(e) => { e.preventDefault(); if (needsValue && !form.value.trim()) return; onRules([...rules, { column, op: form.op, value: needsValue ? form.value.trim() : "" }]); setForm({ ...form, value: "" }); }}>
        <h2>Data rules</h2>
        <p className="muted">Rules are checked on cleaned data here and on every scheduled run.</p>
        <div className="row">
          <label className="opt">Column<select value={column} onChange={(e) => setForm({ ...form, column: e.target.value })}>{names.map((n) => <option key={n}>{n}</option>)}</select></label>
          <label className="opt">Rule<select value={form.op} onChange={(e) => setForm({ ...form, op: e.target.value })}>{Object.entries(RULE_OPS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          {needsValue && <label className="opt">Value<input value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></label>}
          <button className="primary">Add rule</button>
        </div>
        <ul>
          {results.map((r, i) => (
            <li key={i}><span className={r.failed === 0 ? "pass" : "warn"}>{r.failed === 0 ? "✓" : "!"}</span> {r.label}: {r.message} <button type="button" onClick={() => onRules(rules.filter((_, k) => k !== i))}>Remove</button></li>
          ))}
        </ul>
      </form>
      <div className="card">
        <h2>Unusual months</h2>
        <ul>{unusual.length ? unusual.map((u) => <li key={u}>{u}</li>) : <li>Nothing unusual found. This needs a date column and at least 6 months.</li>}</ul>
      </div>
    </>
  );
}

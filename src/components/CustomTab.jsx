import { useState } from "react";
import { DATE_PARTS, parseFormula } from "../formula.js";
import DataTable from "./DataTable.jsx";

export default function CustomTab({ raw, data, formulas, addedRows, onFormulas, onRows, measures, onMeasures }) {
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [draft, setDraft] = useState({});
  const numbers = data.cols.filter((c) => c.type === "number").map((c) => c.name);

  function addColumn(e) {
    e.preventDefault();
    try {
      const n = name.trim();
      if (!n) throw new Error("Give the column a name.");
      if (/[[\]]/.test(n)) throw new Error("The name cannot contain square brackets.");
      if (data.cols.some((c) => c.name === n) || formulas.some((f) => f.name === n)) throw new Error("That column name is already used.");
      parseFormula(text, numbers);
      onFormulas([...formulas, { name: n, text }]);
      setName(""); setText(""); setError("");
    } catch (err) {
      setError(err.message);
    }
  }
  const dates = data.cols.filter((c) => c.type === "date").map((c) => c.name);
  function addDatePart(source, part) {
    const n = `${source} ${part}`;
    if (!data.cols.some((c) => c.name === n) && !formulas.some((f) => f.name === n)) onFormulas([...formulas, { name: n, datePart: part, source }]);
  }
  function addMeasure(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    const n = String(f.get("name")).trim();
    if (!n || measures.some((m) => m.name === n)) return;
    onMeasures([...measures, { name: n, top: f.get("top"), bottom: f.get("bottom"), percent: f.get("percent") === "on" }]);
    e.target.reset();
  }
  function addRow(e) {
    e.preventDefault();
    const row = raw.cols.map((c) => (draft[c.name] ?? "").trim());
    if (row.every((v) => v === "")) return;
    onRows([...addedRows, row]);
    setDraft({});
  }

  return (
    <>
      <form className="card" onSubmit={addColumn}>
        <h2>Create a value</h2>
        <p className="muted">Make a new column from a formula. Examples: <code>[Sales] * 0.2</code> or <code>[Sales] - [Units] * 150</code>.</p>
        <div className="row">
          <label className="opt">New column name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Profit" /></label>
          <label className="opt grow">Formula<input value={text} onChange={(e) => setText(e.target.value)} placeholder="[Sales] * 0.2" /></label>
          <button className="primary">Add column</button>
        </div>
        <div className="row chips">
          <span className="muted">Insert:</span>
          {numbers.map((n) => <button type="button" key={n} onClick={() => setText((t) => `${t}${t && !t.endsWith(" ") ? " " : ""}[${n}]`)}>{n}</button>)}
          {["+", "-", "*", "/", "(", ")"].map((op) => <button type="button" key={op} onClick={() => setText((t) => `${t} ${op} `)}>{op}</button>)}
        </div>
        <p className="warn" role="status">{error}</p>
        <ul>
          {formulas.map((f) => (
            <li key={f.name}><b>{f.name}</b> = <code>{f.datePart ? `${f.datePart} of ${f.source}` : f.text}</code> <button type="button" onClick={() => onFormulas(formulas.filter((g) => g !== f))}>Remove</button></li>
          ))}
        </ul>
        {data.skipped.map((s) => <p className="warn" key={s}>Not calculated. {s}</p>)}
      </form>

      {dates.length > 0 && (
        <div className="card">
          <h2>Date columns</h2>
          {dates.map((d) => (
            <div className="row chips" key={d}><span className="muted">From {d}:</span>{DATE_PARTS.map((p) => <button key={p} onClick={() => addDatePart(d, p)}>Add {p}</button>)}</div>
          ))}
        </div>
      )}
      <form className="card" onSubmit={addMeasure}>
        <h2>Measures</h2>
        <p className="muted">A measure divides one total by another, such as total Profit by total Sales. It appears with the key figures.</p>
        <div className="row">
          <label className="opt">Name<input name="name" placeholder="Profit margin %" /></label>
          <label className="opt">Total of<select name="top">{numbers.map((n) => <option key={n}>{n}</option>)}</select></label>
          <label className="opt">Divided by total of<select name="bottom">{numbers.map((n) => <option key={n}>{n}</option>)}</select></label>
          <label><input type="checkbox" name="percent" /> As percentage</label>
          <button className="primary">Add measure</button>
        </div>
        <ul>{measures.map((m) => <li key={m.name}><b>{m.name}</b> = {m.top} / {m.bottom} <button type="button" onClick={() => onMeasures(measures.filter((x) => x !== m))}>Remove</button></li>)}</ul>
      </form>

      <form className="card" onSubmit={addRow}>
        <h2>Add a row</h2>
        <p className="muted">The row goes through the same cleaning steps. An exact copy of an existing row is removed if duplicate removal is on.</p>
        <div className="fields">
          {raw.cols.map((c) => (
            <label className="opt" key={c.name}>{c.name}
              <input value={draft[c.name] ?? ""} onChange={(e) => setDraft({ ...draft, [c.name]: e.target.value })}
                placeholder={c.type === "date" ? (c.monthFirst ? "MM/DD/YYYY" : "DD/MM/YYYY") : c.type} />
            </label>
          ))}
        </div>
        <button className="primary">Add row</button>
        <ul>
          {addedRows.map((r, i) => (
            <li key={i}>{r.filter(Boolean).join(", ")} <button type="button" onClick={() => onRows(addedRows.filter((_, k) => k !== i))}>Remove</button></li>
          ))}
        </ul>
      </form>

      <div className="card">
        <h2>Your data</h2>
        <DataTable head={data.cols.map((c) => c.name)} rows={data.rows} />
      </div>
    </>
  );
}

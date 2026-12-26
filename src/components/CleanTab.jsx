import { isMiss } from "../engine.js";
import DataTable from "./DataTable.jsx";

const METHOD_NAMES = {
  keep: "Leave empty", drop: "Drop row", mean: "Fill mean", median: "Fill median",
  mode: "Fill most common", zero: "Fill 0", unknown: 'Fill "Unknown"', ffill: "Forward fill",
};
const methodsFor = (type) =>
  type === "number" ? ["keep", "drop", "mean", "median", "mode", "zero", "ffill"]
  : type === "category" || type === "text" ? ["keep", "drop", "mode", "unknown", "ffill"]
  : ["keep", "drop", "mode", "ffill"];

export default function CleanTab({ raw, cfg, data, scores, onChange }) {
  const setColumn = (name, patch) => onChange({ ...cfg, col: { ...cfg.col, [name]: { ...cfg.col[name], ...patch } } });
  return (
    <>
      <div className="card">
        <h2>Data quality score</h2>
        <div className="kpis">
          <div className="kpi"><span className="muted">Before cleaning</span><b>{scores.before.score}/100</b></div>
          <div className="kpi"><span className="muted">After cleaning</span><b>{scores.after.score}/100</b></div>
          {Object.keys(scores.after.parts).map((k) => (
            <div className="kpi" key={k}><span className="muted">{k}</span><b>{Math.round(scores.before.parts[k] * 100)}% → {Math.round(scores.after.parts[k] * 100)}%</b></div>
          ))}
        </div>
        <p className="muted">A higher score means fewer gaps, errors, duplicates and spelling variants. It does not prove that filled values are correct.</p>
      </div>
      <div className="card">
        <h2>Cleaning methods</h2>
        <div className="row">
          <label className="opt">Duplicate rows
            <select value={cfg.dedupe ? "1" : "0"} onChange={(e) => onChange({ ...cfg, dedupe: e.target.value === "1" })}>
              <option value="1">Remove</option>
              <option value="0">Keep</option>
            </select>
          </label>
          <label className="opt">Category spelling
            <select value={cfg.unifyCase ? "1" : "0"} onChange={(e) => onChange({ ...cfg, unifyCase: e.target.value === "1" })}>
              <option value="1">Unify case and spaces</option>
              <option value="0">Leave as is</option>
            </select>
          </label>
          <label className="opt">Outliers
            <select value={cfg.outlier} onChange={(e) => onChange({ ...cfg, outlier: e.target.value })}>
              <option value="keep">Keep</option>
              <option value="iqr-cap">IQR: cap</option>
              <option value="iqr-remove">IQR: remove rows</option>
              <option value="z-cap">Z-score: cap</option>
              <option value="z-remove">Z-score: remove rows</option>
            </select>
          </label>
        </div>
        <p className="muted">IQR flags values far outside the middle half. Z-score flags values over 3 standard deviations from the mean.</p>
        <div className="scroll">
          <table>
            <thead>
              <tr><th>Use</th><th>Column</th><th>Type</th><th>Missing</th><th>Method</th><th>Suggestion</th></tr>
            </thead>
            <tbody>
              {raw.cols.map((c) => (
                <tr key={c.name}>
                  <td>
                    <input type="checkbox" aria-label={`Use ${c.name}`} checked={cfg.col[c.name].keep} disabled={c.type === "empty"}
                      onChange={(e) => setColumn(c.name, { keep: e.target.checked })} />
                  </td>
                  <td>{c.name}</td>
                  <td><span className="tag">{c.type}</span></td>
                  <td>{raw.rows.filter((r) => isMiss(r[c.i])).length}</td>
                  <td>
                    <select aria-label={`Missing values in ${c.name}`} value={cfg.col[c.name].missing} onChange={(e) => setColumn(c.name, { missing: e.target.value })}>
                      {methodsFor(c.type).map((m) => <option key={m} value={m}>{METHOD_NAMES[m]}</option>)}
                    </select>
                  </td>
                  <td className="muted">{cfg.col[c.name].why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card">
        <h2>What changed</h2>
        <p><b>{raw.rows.length}</b> rows in, <b>{data.rows.length}</b> rows out.</p>
        <ul>
          {data.log.length ? data.log.map((l) => <li key={l}>{l}</li>) : <li>Nothing needed changing.</li>}
        </ul>
        <DataTable head={data.cols.map((c) => c.name)} rows={data.rows} />
      </div>
    </>
  );
}

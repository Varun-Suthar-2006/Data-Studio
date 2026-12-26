import { useState } from "react";
import { readFile } from "../readFile.js";
import { buildDataset } from "../dataset.js";
import { joinTables } from "../lib/join.js";
import DataTable from "./DataTable.jsx";

export default function JoinTab({ raw, onJoin }) {
  const [other, setOther] = useState(null);
  const [keys, setKeys] = useState({ main: "", other: "" });
  const [keep, setKeep] = useState(true);
  const [error, setError] = useState("");

  async function pick(file) {
    try {
      const { table } = await readFile(file);
      const second = buildDataset(table, file.name, false).raw;
      const shared = second.cols.find((c) => raw.cols.some((m) => m.name.toLowerCase() === c.name.toLowerCase()));
      setOther(second);
      setKeys({ other: shared?.name ?? second.cols[0].name, main: raw.cols.find((m) => m.name.toLowerCase() === shared?.name.toLowerCase())?.name ?? raw.cols[0].name });
      setError("");
    } catch (e) {
      setError("Could not read that file. " + e.message);
    }
  }
  const mainKey = raw.cols.some((c) => c.name === keys.main) ? keys.main : raw.cols[0].name;
  const result = other && joinTables(raw, other, mainKey, keys.other, keep);

  /* append: same columns by name, more rows */
  const matching = other ? raw.cols.filter((c) => other.cols.some((o) => o.name.toLowerCase() === c.name.toLowerCase())).length : 0;
  function append() {
    const from = raw.cols.map((c) => other.cols.findIndex((o) => o.name.toLowerCase() === c.name.toLowerCase()));
    onJoin([raw.cols.map((c) => c.name), ...raw.rows, ...other.rows.map((r) => from.map((i) => (i < 0 ? "" : r[i])))]);
  }
  return (
    <>
      <div className="card">
        <h2>Combine with a second file</h2>
        <p className="muted">Columns from the second file are added to your data where the chosen columns match.</p>
        <input className="file" type="file" accept=".csv,.tsv,.txt,.xlsx,.xls,.json" onChange={(e) => e.target.files[0] && pick(e.target.files[0])} />
        <p className="warn" role="status">{error}</p>
        {other && (
          <>
            <div className="row">
              <label className="opt">Column in your data
                <select value={mainKey} onChange={(e) => setKeys({ ...keys, main: e.target.value })}>{raw.cols.map((c) => <option key={c.name}>{c.name}</option>)}</select>
              </label>
              <label className="opt">Column in {other.name}
                <select value={keys.other} onChange={(e) => setKeys({ ...keys, other: e.target.value })}>{other.cols.map((c) => <option key={c.name}>{c.name}</option>)}</select>
              </label>
              <label className="opt">Rows without a match
                <select value={keep ? "1" : "0"} onChange={(e) => setKeep(e.target.value === "1")}><option value="1">Keep them</option><option value="0">Remove them</option></select>
              </label>
              <button className="primary" disabled={result.table.length < 2} onClick={() => onJoin(result.table)}>Join files</button>
            </div>
            <p><b>{result.matched}</b> of {result.total} rows match.{result.repeated > 0 && ` The second file repeats ${result.repeated} key(s); only the first match is used.`}</p>
            <p><button disabled={!matching} onClick={append}>Append as new rows instead</button> <span className="muted">{matching} of {raw.cols.length} column names match. Unmatched columns in the second file are ignored.</span></p>
            <p className="muted">Joining or appending starts a new cleaning session: formulas, charts and settings are reset.</p>
          </>
        )}
      </div>
      {result && <div className="card"><h2>Preview</h2><DataTable head={result.table[0]} rows={result.table.slice(1)} /></div>}
    </>
  );
}

import { useState } from "react";
import * as XLSX from "xlsx";
import { pyScript } from "../engine.js";
import { extendScript } from "../formula.js";
import { download, downloadCsv, safe } from "../lib/files.js";
import { applyProject, toProject } from "../lib/project.js";
import { applyFilters } from "../lib/filters.js";
import { makeReport } from "../lib/report.js";

export default function ExportTab({ raw, data, state, scores, onProject }) {
  const [copied, setCopied] = useState("Copy code");
  const [message, setMessage] = useState("");
  /* the script reads the input file, so hand-added rows are appended inside it */
  const code = extendScript(pyScript(raw.name, raw, state.cfg), raw, state.addedRows, data.applied);
  const head = data.cols.map((c) => c.name);

  function saveExcel() {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([head.map(safe), ...data.rows.map((r) => r.map(safe))]), "Cleaned");
    XLSX.writeFile(wb, "cleaned_data.xlsx");
  }
  async function report() {
    setMessage("Building the report…");
    try {
      const view = applyFilters(data, state.filters);
      await makeReport({ name: raw.name, data: view.data, filterText: view.text, log: data.log, before: scores.before, after: scores.after, charts: state.charts });
      setMessage("Report created.");
    } catch (e) {
      setMessage("Could not create the report. " + e.message);
    }
  }
  async function openProject(file) {
    try {
      onProject(applyProject(raw, state, JSON.parse(await file.text())));
      setMessage("Project settings applied to the current file.");
    } catch (e) {
      setMessage("Could not open that project. " + e.message);
    }
  }
  return (
    <>
      <div className="card">
        <h2>Download results</h2>
        <div className="row">
          <button className="primary" onClick={report}>PDF report</button>
          <button onClick={() => downloadCsv(head, data.rows, "cleaned_data.csv")}>Cleaned CSV</button>
          <button onClick={saveExcel}>Cleaned Excel</button>
          <button onClick={() => download(new Blob([code], { type: "text/plain" }), "clean_data.py")}>Python script</button>
          {raw.joined && <button onClick={() => downloadCsv(raw.cols.map((c) => c.name), raw.rows.slice(0, raw.rows.length - state.addedRows.length), "joined_data.csv")}>Joined input for the script</button>}
        </div>
      </div>
      <div className="card">
        <h2>Project</h2>
        <p className="muted">Saves your cleaning settings, formulas, added rows, filters and charts. Load next month's file first, then open the project to reuse them.</p>
        <div className="row">
          <button onClick={() => download(new Blob([JSON.stringify(toProject(raw, state), null, 2)], { type: "application/json" }), "project.json")}>Save project</button>
          <label className="opt">Open project<input className="file" type="file" accept=".json" onChange={(e) => { if (e.target.files[0]) openProject(e.target.files[0]); e.target.value = ""; }} /></label>
        </div>
        <p role="status">{message}</p>
      </div>
      <div className="card">
        <h2>The same cleaning in pandas</h2>
        <button onClick={() => navigator.clipboard.writeText(code).then(() => setCopied("Copied"), () => setCopied("Copy failed, select the code"))}>{copied}</button>
        <pre>{code}</pre>
      </div>
    </>
  );
}

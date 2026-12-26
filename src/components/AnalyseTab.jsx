import { useMemo } from "react";
import { clean, columns, correlations, isMiss, stats } from "../engine.js";
import { findingsFor } from "../lib/analysis.js";
import DataTable from "./DataTable.jsx";

function analyse(raw, cfg, data) {
  const { num } = columns(data);
  const cor = correlations(data);
  const nm = (j) => data.cols[j].name;
  const findings = findingsFor(data);

  const summary = num.map((j) => {
    const s = stats(data.rows.map((r) => r[j])) || {};
    return [nm(j), s.n, s.mean, s.median, s.std, s.min, s.max];
  });

  const methodNames = { drop: "Drop row", mean: "Fill mean", median: "Fill median", zero: "Fill 0" };
  const comparison = [];
  num.filter((j) => !data.cols[j].calculated && raw.rows.some((r) => isMiss(r[data.cols[j].i]))).forEach((j) => {
    const c = data.cols[j];
    Object.entries(methodNames).forEach(([method, label]) => {
      const alt = { ...cfg, col: { ...cfg.col, [c.name]: { ...cfg.col[c.name], missing: method } } };
      const d = clean(raw, alt);
      const k = d.cols.findIndex((x) => x.name === c.name);
      const st = stats(d.rows.map((r) => r[k]));
      if (st) comparison.push([c.name, label, d.rows.length, st.mean, st.median, st.std]);
    });
  });

  return { findings, summary, comparison, pairs: cor.slice(0, 15).map((c) => [`${nm(c.a)} / ${nm(c.b)}`, c.r]) };
}

export default function AnalyseTab({ raw, cfg, data }) {
  const { findings, summary, comparison, pairs } = useMemo(() => analyse(raw, cfg, data), [raw, cfg, data]);
  return (
    <>
      <div className="card">
        <h2>Findings</h2>
        <ul>{findings.length ? findings.map((f) => <li key={f}>{f}</li>) : <li>No strong patterns found.</li>}</ul>
      </div>
      <div className="card">
        <h2>Numeric summary</h2>
        <DataTable head={["Column", "Count", "Mean", "Median", "Std dev", "Min", "Max"]} rows={summary} />
      </div>
      <div className="grid">
        <div className="card">
          <h2>Correlations</h2>
          <DataTable head={["Pair", "r"]} rows={pairs} />
        </div>
        <div className="card">
          <h2>Compare missing-value methods</h2>
          {comparison.length ? <DataTable head={["Column", "Method", "Rows", "Mean", "Median", "Std dev"]} rows={comparison} />
            : <p className="muted">No numeric column has missing values.</p>}
        </div>
      </div>
    </>
  );
}

import { useMemo, useState } from "react";
import { fmt } from "../format.js";
import { suggestedCharts, usable } from "../lib/charts.js";
import ChartCard from "./ChartCard.jsx";
import DataTable from "./DataTable.jsx";

/* Read-only dashboard built from the last successful run */
export default function SnapshotView({ snapshot, theme = "light" }) {
  const data = useMemo(() => ({ cols: snapshot.cols, rows: snapshot.rows }), [snapshot]);
  const charts = useMemo(() => (snapshot.charts.length ? snapshot.charts : suggestedCharts(data)).filter((c) => usable(data, c)), [snapshot, data]);
  const [drill, setDrill] = useState(null);
  const kpis = snapshot.kpis ?? [["Rows", snapshot.rows.length]];
  return (
    <>
      <p className="muted">Updated {new Date(snapshot.at).toLocaleString("en-IN")}{snapshot.restricted && `. You see only rows where ${snapshot.restricted}`}</p>
      {snapshot.alerts.length > 0 && <div className="card"><h2>Alerts</h2><ul>{snapshot.alerts.map((a) => <li className="warn" key={a}>{a}</li>)}</ul></div>}
      <div className="kpis">{kpis.map(([k, v]) => <div className="kpi" key={k}><span className="muted">{k}</span><b>{fmt(v)}</b></div>)}</div>
      {drill && (
        <div className="card drill">
          <div className="row between"><h2>{drill.label} ({drill.rows.length} rows)</h2><button onClick={() => setDrill(null)}>Close</button></div>
          <DataTable head={data.cols.map((c) => c.name)} rows={drill.rows} />
        </div>
      )}
      <div className="grid readonly">
        {charts.map((c) => <ChartCard key={c.id} data={data} chart={c} theme={theme} onUpdate={() => {}} onRemove={() => {}} onMove={() => {}} onDrag={() => {}} onDropOn={() => {}} onDrill={setDrill} />)}
      </div>
      <div className="card"><h2>Data</h2><DataTable head={data.cols.map((c) => c.name)} rows={data.rows} /></div>
    </>
  );
}

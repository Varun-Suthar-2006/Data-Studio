import { useMemo, useState } from "react";
import { isMiss, toNum } from "../engine.js";
import { fmt } from "../format.js";

const PAGE = 25;

export default function CompareTab({ raw, data }) {
  const [view, setView] = useState("changed");
  const [page, setPage] = useState(0);
  const { changed, removed, all } = useMemo(() => {
    const kept = new Set();
    const all = data.rows.map((r) => {
      kept.add(r.source);
      const cells = data.cols.map((c, j) => {
        const before = raw.rows[r.source][c.i], after = r[j];
        let kind = "";
        if (isMiss(before)) kind = after === null ? "" : "filled";
        else if (after === null) kind = "invalid";
        else if (c.type === "number") kind = Number(String(before).trim()) === after ? "" : toNum(before) === after ? "formatted" : "changed";
        else if (c.type !== "date") kind = String(before) === after ? "" : "changed";
        return { before, after, kind };
      });
      return { source: r.source, cells };
    });
    return {
      all,
      changed: all.filter((r) => r.cells.some((c) => c.kind)),
      removed: raw.rows.map((r, i) => ({ source: i, cells: data.cols.map((c) => ({ after: r[c.i], kind: "removed" })) })).filter((r) => !kept.has(r.source)),
    };
  }, [raw, data]);

  const list = { changed, removed, all }[view];
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const current = Math.min(page, pages - 1);
  return (
    <div className="card">
      <div className="row">
        {[["changed", `Changed rows (${changed.length})`], ["removed", `Removed rows (${removed.length})`], ["all", `All kept rows (${all.length})`]].map(([id, label]) => (
          <button key={id} className={view === id ? "primary" : ""} onClick={() => { setView(id); setPage(0); }}>{label}</button>
        ))}
      </div>
      <p className="legend">
        <span className="c-filled">Filled</span> <span className="c-changed">Changed</span> <span className="c-formatted">Number format fixed</span> <span className="c-invalid">Invalid, now empty</span> <span className="c-removed">Removed</span>
        <span className="muted"> The small struck text is the original value. Date reformatting is not highlighted.</span>
      </p>
      <div className="scroll">
        <table>
          <thead><tr><th>File row</th>{data.cols.map((c) => <th key={c.name}>{c.name}</th>)}</tr></thead>
          <tbody>
            {list.slice(current * PAGE, (current + 1) * PAGE).map((r) => (
              <tr key={r.source}>
                <td className="muted">{r.source + 1}</td>
                {r.cells.map((c, j) => (
                  <td key={j} className={c.kind ? "c-" + c.kind : ""}>
                    {fmt(c.after)}
                    {(c.kind === "changed" || c.kind === "formatted" || c.kind === "invalid") && <del>{String(c.before)}</del>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="row pager">
        <button disabled={!current} onClick={() => setPage(current - 1)}>Previous</button>
        <span className="muted">Page {current + 1} of {pages}</span>
        <button disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</button>
      </div>
    </div>
  );
}

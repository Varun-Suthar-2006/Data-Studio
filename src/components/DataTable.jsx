import { useState } from "react";
import { fmt } from "../format.js";

const PAGE = 25;
const asNumber = (v) => (typeof v === "number" ? v : Number(String(v).replace(/[₹$€£,\s%]/g, "")));
const empty = (v) => v === null || v === undefined || v === "";

function compare(a, b) {
  const x = asNumber(a), y = asNumber(b);
  if (!Number.isNaN(x) && !Number.isNaN(y)) return x - y;
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

export default function DataTable({ head, rows }) {
  const [sort, setSort] = useState({ col: null, dir: 1 });
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  const q = query.trim().toLowerCase();
  let shown = q ? rows.filter((r) => r.some((v) => String(v ?? "").toLowerCase().includes(q))) : rows;
  if (sort.col !== null && sort.col < head.length) {
    shown = [...shown].sort((a, b) => {
      const x = a[sort.col], y = b[sort.col];
      if (empty(x) || empty(y)) return empty(x) - empty(y); /* blanks stay last */
      return sort.dir * compare(x, y);
    });
  }
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const current = Math.min(page, pages - 1);

  function toggle(col) {
    setSort(sort.col !== col ? { col, dir: 1 } : sort.dir === 1 ? { col, dir: -1 } : { col: null, dir: 1 });
    setPage(0);
  }

  return (
    <>
      <input className="search" type="search" placeholder="Search table" aria-label="Search table" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} />
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {head.map((h, i) => (
                <th key={i} aria-sort={sort.col === i ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
                  <button className="sort" onClick={() => toggle(i)}>{h} {sort.col === i ? (sort.dir === 1 ? "▲" : "▼") : "↕"}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.slice(current * PAGE, (current + 1) * PAGE).map((r, i) => (
              <tr key={i}>{r.map((v, j) => <td key={j}>{fmt(v)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="row pager">
        <button disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</button>
        <span className="muted">Page {current + 1} of {pages} · {shown.length.toLocaleString("en-IN")} rows</span>
        <button disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</button>
      </div>
    </>
  );
}

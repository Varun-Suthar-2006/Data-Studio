import { useState } from "react";
import DataTable from "./DataTable.jsx";

export default function LoadTab({ raw, note, onFile, book, onSheet }) {
  const [over, setOver] = useState(false);
  return (
    <>
      <div
        className={over ? "card drop over" : "card drop"}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]);
        }}
      >
        <h2>Add your raw data</h2>
        <p className="muted">CSV, TSV, Excel or JSON. Drop a file here or choose one.</p>
        <input className="file" type="file" accept=".csv,.tsv,.txt,.xlsx,.xls,.json" onChange={(e) => e.target.files[0] && onFile(e.target.files[0])} />
        {book && (
          <label className="opt">Excel sheet
            <select value={book.sheet} onChange={(e) => onSheet(e.target.value)}>{book.sheets.map((s) => <option key={s}>{s}</option>)}</select>
          </label>
        )}
        <p className="warn" role="status">{note}</p>
      </div>
      <div className="card">
        <h2>{raw.isSample ? "Example data loaded (made up)" : raw.name}</h2>
        <p>
          {raw.rows.length.toLocaleString("en-IN")} rows, {raw.cols.length} columns.
          {raw.isSample && " It has deliberate problems so you can try each step."}
        </p>
        <DataTable head={raw.cols.map((c) => c.name)} rows={raw.rows} />
      </div>
    </>
  );
}

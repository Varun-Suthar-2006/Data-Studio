import Papa from "papaparse";

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/* a leading ' stops spreadsheet apps from running a cell as a formula; signed numbers are left alone */
export const safe = (v) => (typeof v === "string" && /^[=+\-@\t\r]/.test(v) && !/^[+-]?[\d.,]+$/.test(v) ? "'" + v : v);
export function downloadCsv(head, rows, filename) {
  const csv = Papa.unparse({ fields: head.map(safe), data: rows.map((r) => r.map(safe)) });
  download(new Blob(["\ufeff" + csv], { type: "text/csv" }), filename);
}

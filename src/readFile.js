import Papa from "papaparse";
import * as XLSX from "xlsx";

/* Returns { table: array of rows with the header first, note } */
export async function readFile(file, sheet) {
  if (/\.xlsx?$/i.test(file.name)) {
    const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
    const tab = wb.SheetNames.includes(sheet) ? sheet : wb.SheetNames[0];
    const table = XLSX.utils
      .sheet_to_json(wb.Sheets[tab], { header: 1, defval: "" })
      .map((r) => r.map((v) => (v instanceof Date ? new Date(v.getTime() + 43200000).toISOString().slice(0, 10) : v)));
    const note = wb.SheetNames.length > 1 ? `Loaded the sheet "${tab}".` : "";
    return { table, note, sheets: wb.SheetNames, sheet: tab };
  }
  if (/\.json$/i.test(file.name)) {
    const j = JSON.parse(await file.text());
    if (!Array.isArray(j) || !j.every((o) => o && typeof o === "object")) throw new Error("JSON must be an array of records.");
    const keys = [...new Set(j.flatMap((o) => Object.keys(o)))];
    const table = [keys, ...j.map((o) => keys.map((k) => (o[k] && typeof o[k] === "object" ? JSON.stringify(o[k]) : o[k] ?? "")))];
    return { table, note: "" };
  }
  return { table: Papa.parse(await file.text(), { skipEmptyLines: true }).data, note: "" };
}

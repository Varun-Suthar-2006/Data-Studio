import { readFile, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import pg from "pg";
import mysql from "mysql2/promise";

const MAX_BYTES = 25 * 1024 * 1024, MAX_ROWS = 200000;

const cell = (v) =>
  v === null || v === undefined ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === "object" ? JSON.stringify(v) : String(v);

function fromRecords(records) {
  if (!Array.isArray(records) || !records.every((r) => r && typeof r === "object")) throw new Error("The source did not return a list of records.");
  const keys = [...new Set(records.flatMap((r) => Object.keys(r)))];
  return [keys, ...records.map((r) => keys.map((k) => cell(r[k])))];
}
function fromBytes(bytes, name, sheet) {
  if (/\.xlsx?$/i.test(name)) {
    const wb = XLSX.read(bytes, { cellDates: true });
    const tab = sheet || wb.SheetNames[0];
    if (!wb.Sheets[tab]) throw new Error(`Sheet "${tab}" was not found.`);
    return XLSX.utils.sheet_to_json(wb.Sheets[tab], { header: 1, defval: "" })
      .map((r) => r.map((v) => (v instanceof Date ? new Date(v.getTime() + 43200000).toISOString().slice(0, 10) : cell(v))));
  }
  const text = bytes.toString("utf8").replace(/^\ufeff/, "");
  if (/\.json$/i.test(name)) return fromRecords(JSON.parse(text));
  return Papa.parse(text, { skipEmptyLines: true }).data;
}

async function download(url, headers) {
  if (!/^https?:\/\//i.test(url)) throw new Error("The address must start with http:// or https://");
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`The address answered with status ${res.status}.`);
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error("The response is larger than 25 MB.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/* Only one read statement, inside a read-only transaction */
function readQuery(query) {
  const q = String(query || "").trim().replace(/;\s*$/, "");
  if (!/^(select|with)\b/i.test(q)) throw new Error("The query must start with SELECT or WITH.");
  return q;
}
async function postgres(s) {
  const client = new pg.Client({ connectionString: s.url, connectionTimeoutMillis: 15000, statement_timeout: 60000 });
  await client.connect();
  try {
    await client.query("BEGIN READ ONLY");
    /* the extended protocol makes PostgreSQL refuse more than one statement */
    const result = await client.query({ text: readQuery(s.query), queryMode: "extended", rowMode: "array", types: { getTypeParser: () => (v) => v } });
    return [result.fields.map((f) => f.name), ...result.rows.map((r) => r.map(cell))];
  } finally {
    await client.end();
  }
}
async function mysqlSource(s) {
  const db = await mysql.createConnection({ uri: s.url, dateStrings: true, connectTimeout: 15000 });
  try {
    await db.query("START TRANSACTION READ ONLY");
    const [rows, fields] = await db.query({ sql: readQuery(s.query), rowsAsArray: true, timeout: 60000 });
    return [fields.map((f) => f.name), ...rows.map((r) => r.map(cell))];
  } finally {
    await db.end();
  }
}

export const SOURCE_TYPES = ["postgres", "mysql", "rest", "url", "folder"];

export async function fetchTable(source, dataDir) {
  let table;
  if (source.type === "postgres") table = await postgres(source);
  else if (source.type === "mysql") table = await mysqlSource(source);
  else if (source.type === "rest") {
    let json = JSON.parse((await download(source.url, source.token ? { Authorization: `Bearer ${source.token}` } : {})).toString("utf8"));
    for (const step of String(source.path || "").split(".").filter(Boolean)) json = json?.[step];
    table = fromRecords(json);
  } else if (source.type === "url") {
    const format = source.format || "csv"; /* a published Google Sheet link gives CSV */
    table = fromBytes(await download(source.url, {}), "remote." + format, source.sheet);
  } else if (source.type === "folder") {
    const file = join(dataDir, "inbox", basename(String(source.file || "")));
    if ((await stat(file)).size > MAX_BYTES) throw new Error("The file is larger than 25 MB.");
    table = fromBytes(await readFile(file), file, source.sheet);
  } else throw new Error("Unknown source type.");
  if (table.length > MAX_ROWS + 1) throw new Error(`The source has more than ${MAX_ROWS} rows.`);
  return table;
}

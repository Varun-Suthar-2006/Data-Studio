import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

export function openDb(dir) {
  mkdirSync(join(dir, "inbox"), { recursive: true });
  const db = new DatabaseSync(join(dir, "workbench.db"));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, hash TEXT NOT NULL, role TEXT NOT NULL, row_column TEXT, row_value TEXT);
    CREATE TABLE IF NOT EXISTS pipelines (id INTEGER PRIMARY KEY, name TEXT NOT NULL, source TEXT NOT NULL, project TEXT, schedule TEXT, recipients TEXT, published INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS runs (id INTEGER PRIMARY KEY, pipeline_id INTEGER NOT NULL REFERENCES pipelines(id) ON DELETE CASCADE, at TEXT NOT NULL, ok INTEGER NOT NULL, message TEXT NOT NULL, rows INTEGER, quality INTEGER);
    CREATE TABLE IF NOT EXISTS snapshots (pipeline_id INTEGER PRIMARY KEY REFERENCES pipelines(id) ON DELETE CASCADE, at TEXT NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS shares (token TEXT PRIMARY KEY, pipeline_id INTEGER NOT NULL REFERENCES pipelines(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY, pipeline_id INTEGER NOT NULL REFERENCES pipelines(id) ON DELETE CASCADE, author TEXT NOT NULL, at TEXT NOT NULL, text TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, at TEXT NOT NULL, user TEXT NOT NULL, action TEXT NOT NULL);
  `);
  return db;
}

import express from "express";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import cron from "node-cron";
import { openDb } from "./db.js";
import { checkPassword, decrypt, encrypt, hashPassword, loadSecret, sign, verify } from "./security.js";
import { SOURCE_TYPES, fetchTable } from "./connectors.js";
import { process_ } from "./pipeline.js";
import { mailReady, report, sendMail } from "./mail.js";
import { aiReady, askAi } from "./ai.js";

const RANK = { viewer: 1, editor: 2, admin: 3 };
const fail = (status, message) => Object.assign(new Error(message), { status });
const now = () => new Date().toISOString();

export function createApp({ dataDir, distDir }) {
  const db = openDb(dataDir);
  const secret = loadSecret(dataDir);
  const tasks = new Map();
  const running = new Set();
  const get = (sql, ...a) => db.prepare(sql).get(...a);
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);
  const audit = (user, action) => run("INSERT INTO audit (at, user, action) VALUES (?, ?, ?)", now(), user, action);

  /* ---------- running a pipeline ---------- */
  async function runPipeline(id, by) {
    const p = get("SELECT * FROM pipelines WHERE id = ?", id);
    if (!p) throw fail(404, "Pipeline not found.");
    if (running.has(p.id)) throw fail(409, "This pipeline is already running.");
    running.add(p.id);
    try {
      const table = await fetchTable(decrypt(secret, p.source), dataDir);
      const result = process_(table, p.name, p.project ? JSON.parse(p.project) : null);
      run("INSERT INTO snapshots (pipeline_id, at, data) VALUES (?, ?, ?) ON CONFLICT(pipeline_id) DO UPDATE SET at = excluded.at, data = excluded.data", p.id, now(), JSON.stringify(result));
      let message = result.alerts.length ? `${result.alerts.length} alert(s)` : "Success";
      if (p.recipients) {
        try {
          const mail = report(p.name, result);
          await sendMail(p.recipients, `${result.alerts.length ? "Alert: " : ""}${p.name} report`, mail.text, mail.attachments);
          message += ", email sent";
        } catch (e) {
          message += `, email failed: ${e.message}`;
        }
      }
      run("INSERT INTO runs (pipeline_id, at, ok, message, rows, quality) VALUES (?, ?, 1, ?, ?, ?)", p.id, now(), message, result.rows.length, result.quality);
      audit(by, `ran "${p.name}"`);
      return { ok: true, message, rows: result.rows.length };
    } catch (e) {
      /* a failed run keeps the last good snapshot */
      run("INSERT INTO runs (pipeline_id, at, ok, message) VALUES (?, ?, 0, ?)", p.id, now(), e.message || "Failed");
      if (p.recipients && mailReady()) await sendMail(p.recipients, `Failed: ${p.name}`, `The scheduled run failed.\n${e.message}`).catch(() => {});
      return { ok: false, message: e.message || "Failed" };
    } finally {
      running.delete(p.id);
    }
  }
  function schedule(p) {
    tasks.get(p.id)?.stop();
    tasks.delete(p.id);
    if (p.schedule) tasks.set(p.id, cron.schedule(p.schedule, () => runPipeline(p.id, "scheduler").catch(() => {}), { timezone: process.env.TZ_NAME || "Asia/Kolkata" }));
  }
  all("SELECT * FROM pipelines").forEach(schedule);

  /* ---------- web ---------- */
  const app = express();
  app.use(express.json({ limit: "5mb" }));
  const route = (fn) => async (req, res, next) => {
    try { res.json((await fn(req, res)) ?? { ok: true }); } catch (e) { next(e); }
  };
  const need = (role) => (req, res, next) => {
    const token = verify(secret, req.headers.authorization?.replace("Bearer ", ""));
    const user = token && get("SELECT * FROM users WHERE id = ?", token.id);
    if (!user) return next(fail(401, "Please sign in."));
    if (RANK[user.role] < RANK[role]) return next(fail(403, `This needs the ${role} role.`));
    req.user = user;
    next();
  };
  const credentials = (body) => {
    const email = String(body?.email || "").trim().toLowerCase(), password = String(body?.password || "");
    if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw fail(400, "Enter a valid email address.");
    if (password.length < 8) throw fail(400, "The password needs at least 8 characters.");
    return { email, password };
  };
  const session = (u) => ({ token: sign(secret, { id: u.id }), user: { email: u.email, role: u.role } });

  app.get("/api/status", route(() => ({ setup: !get("SELECT 1 FROM users"), email: mailReady(), ai: aiReady() })));

  app.post("/api/setup", route((req) => {
    if (get("SELECT 1 FROM users")) throw fail(403, "Setup is already done.");
    const { email, password } = credentials(req.body);
    run("INSERT INTO users (email, hash, role) VALUES (?, ?, 'admin')", email, hashPassword(password));
    audit(email, "created the admin account");
    return session(get("SELECT * FROM users WHERE email = ?", email));
  }));
  const attempts = new Map();
  app.post("/api/login", route((req) => {
    const key = `${req.ip} ${String(req.body?.email).toLowerCase()}`;
    const a = attempts.get(key);
    if (a && a.count >= 5 && Date.now() - a.at < 300000) throw fail(429, "Too many attempts. Wait 5 minutes.");
    const user = get("SELECT * FROM users WHERE email = ?", String(req.body?.email || "").trim().toLowerCase());
    if (!user || !checkPassword(String(req.body?.password || ""), user.hash)) {
      attempts.set(key, { count: a && Date.now() - a.at < 300000 ? a.count + 1 : 1, at: Date.now() });
      throw fail(401, "Wrong email or password.");
    }
    attempts.delete(key);
    return session(user);
  }));

  app.get("/api/users", need("admin"), route(() => all("SELECT id, email, role, row_column, row_value FROM users")));
  app.post("/api/users", need("admin"), route((req) => {
    const { email, password } = credentials(req.body);
    const { role, rowColumn, rowValue } = req.body;
    if (!RANK[role]) throw fail(400, "Choose a role.");
    if (get("SELECT 1 FROM users WHERE email = ?", email)) throw fail(409, "That email already has an account.");
    run("INSERT INTO users (email, hash, role, row_column, row_value) VALUES (?, ?, ?, ?, ?)", email, hashPassword(password), role, (role === "viewer" && rowColumn) || null, (role === "viewer" && rowValue) || null);
    audit(req.user.email, `added ${role} ${email}`);
  }));
  app.delete("/api/users/:id", need("admin"), route((req) => {
    if (Number(req.params.id) === req.user.id) throw fail(400, "You cannot delete your own account.");
    run("DELETE FROM users WHERE id = ?", req.params.id);
    audit(req.user.email, `removed user ${req.params.id}`);
  }));
  app.get("/api/audit", need("admin"), route(() => all("SELECT at, user, action FROM audit ORDER BY id DESC LIMIT 200")));
  app.get("/api/backup", need("admin"), (req, res, next) => {
    try {
      const file = join(dataDir, `backup-${Date.now()}.db`);
      db.exec(`VACUUM INTO '${file.replaceAll("'", "''")}'`);
      audit(req.user.email, "downloaded a backup");
      res.download(file, "workbench-backup.db");
    } catch (e) { next(e); }
  });

  /* ---------- pipelines ---------- */
  app.get("/api/inbox", need("editor"), route(() => readdir(join(dataDir, "inbox"))));

  app.get("/api/pipelines", need("viewer"), route((req) => {
    const editor = RANK[req.user.role] >= 2;
    return all(`SELECT id, name, schedule, recipients, published, source FROM pipelines ${editor ? "" : "WHERE published = 1"}`).map(({ source, recipients, ...p }) => ({
      ...p,
      ...(editor ? { recipients, type: decrypt(secret, source).type } : {}), /* passwords are never sent back */
      last: get("SELECT at, ok, message, rows, quality FROM runs WHERE pipeline_id = ? ORDER BY id DESC LIMIT 1", p.id) ?? null,
    }));
  }));
  app.post("/api/pipelines", need("editor"), route((req) => {
    const { name, source, project, schedule: cronText, recipients, published } = req.body;
    if (!String(name || "").trim()) throw fail(400, "Give the pipeline a name.");
    if (!SOURCE_TYPES.includes(source?.type)) throw fail(400, "Choose a source type.");
    if (cronText && !cron.validate(cronText)) throw fail(400, "The schedule is not a valid cron expression.");
    if (project && project.kind !== "workbench-project") throw fail(400, "That is not a project file.");
    const { lastInsertRowid } = run("INSERT INTO pipelines (name, source, project, schedule, recipients, published) VALUES (?, ?, ?, ?, ?, ?)",
      name.trim(), encrypt(secret, source), project ? JSON.stringify(project) : null, cronText || null, recipients || null, published ? 1 : 0);
    schedule(get("SELECT * FROM pipelines WHERE id = ?", lastInsertRowid));
    audit(req.user.email, `created "${name.trim()}"`);
    return { id: Number(lastInsertRowid) };
  }));
  app.delete("/api/pipelines/:id", need("editor"), route((req) => {
    tasks.get(Number(req.params.id))?.stop();
    tasks.delete(Number(req.params.id));
    run("DELETE FROM pipelines WHERE id = ?", req.params.id);
    audit(req.user.email, `deleted pipeline ${req.params.id}`);
  }));
  app.post("/api/pipelines/:id/run", need("editor"), route((req) => runPipeline(Number(req.params.id), req.user.email)));
  app.get("/api/pipelines/:id/runs", need("editor"), route((req) => all("SELECT at, ok, message, rows, quality FROM runs WHERE pipeline_id = ? ORDER BY id DESC LIMIT 30", req.params.id)));

  /* Row-level access: a restricted viewer only ever receives their own rows, and figures worked out from them */
  async function snapshotFor(id, user) {
    const p = get("SELECT * FROM pipelines WHERE id = ?", id);
    if (!p || (user?.role === "viewer" && !p.published)) throw fail(404, "Dashboard not found.");
    const s = get("SELECT * FROM snapshots WHERE pipeline_id = ?", p.id);
    if (!s) throw fail(404, "This pipeline has not run successfully yet.");
    let data = { ...JSON.parse(s.data), at: s.at };
    if (user?.row_column) {
      const j = data.cols.findIndex((c) => c.name === user.row_column);
      const rows = j < 0 ? [] : data.rows.filter((r) => String(r[j]).toLowerCase() === String(user.row_value).toLowerCase());
      data = { name: data.name, at: data.at, cols: data.cols, rows, charts: data.charts, targets: {}, alerts: [], findings: [], anomalies: [], rules: [], log: [], restricted: `${user.row_column} = ${user.row_value}` };
    }
    return data;
  }
  app.get("/api/pipelines/:id/snapshot", need("viewer"), route((req) => snapshotFor(req.params.id, req.user)));

  app.get("/api/pipelines/:id/comments", need("viewer"), route(async (req) => {
    await snapshotFor(req.params.id, req.user);
    return all("SELECT author, at, text FROM comments WHERE pipeline_id = ? ORDER BY id", req.params.id);
  }));
  app.post("/api/pipelines/:id/comments", need("viewer"), route(async (req) => {
    await snapshotFor(req.params.id, req.user);
    const text = String(req.body?.text || "").trim().slice(0, 1000);
    if (!text) throw fail(400, "Write a comment first.");
    run("INSERT INTO comments (pipeline_id, author, at, text) VALUES (?, ?, ?, ?)", req.params.id, req.user.email, now(), text);
  }));

  app.post("/api/pipelines/:id/share", need("editor"), route(async (req) => {
    await snapshotFor(req.params.id, req.user);
    const days = Math.min(90, Math.max(1, Number(req.body?.days) || 7));
    const token = randomBytes(24).toString("base64url");
    run("INSERT INTO shares (token, pipeline_id, expires) VALUES (?, ?, ?)", token, req.params.id, Date.now() + days * 86400000);
    audit(req.user.email, `created a ${days}-day link for pipeline ${req.params.id}`);
    return { token, days };
  }));
  app.delete("/api/pipelines/:id/share", need("editor"), route((req) => {
    run("DELETE FROM shares WHERE pipeline_id = ?", req.params.id);
    audit(req.user.email, `removed links for pipeline ${req.params.id}`);
  }));
  app.get("/api/shared/:token", route((req) => {
    const s = get("SELECT * FROM shares WHERE token = ? AND expires > ?", req.params.token, Date.now());
    if (!s) throw fail(404, "This link is not valid or has expired.");
    return snapshotFor(s.pipeline_id);
  }));

  app.post("/api/ai", need("editor"), route(async (req) => ({ answer: await askAi(req.body?.question, req.body?.summary) })));

  app.use("/api", (req, res) => res.status(404).json({ error: "Not found" }));
  if (distDir && existsSync(distDir)) app.use(express.static(distDir));
  app.use((err, req, res, next) => res.status(err.status || 500).json({ error: err.status ? err.message : "Server error: " + err.message }));

  return { app, runPipeline, close: () => { tasks.forEach((t) => t.stop()); db.close(); } };
}

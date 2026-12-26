import { useCallback, useEffect, useState } from "react";
import { api, useServer } from "../api.js";
import { toProject } from "../lib/project.js";
import { download } from "../lib/files.js";
import SnapshotView from "./SnapshotView.jsx";
import DataTable from "./DataTable.jsx";

const SCHEDULES = [["", "Only when I press Run"], ["0 * * * *", "Every hour"], ["0 9 * * *", "Daily at 9 am"], ["0 9 * * 1", "Mondays at 9 am"], ["0 9 1 * *", "1st of each month"], ["custom", "Custom (cron)"]];
const TYPES = { postgres: "PostgreSQL database", mysql: "MySQL database", rest: "REST API (JSON)", url: "Web file or published Google Sheet", folder: "File in the server's inbox folder" };
const value = (form, key) => String(form.get(key) ?? "").trim();

function SignIn({ setup, onDone }) {
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    try { onDone(await api(setup ? "/setup" : "/login", { email: value(f, "email"), password: String(f.get("password")) })); }
    catch (err) { setError(err.message); }
  }
  return (
    <form className="card" onSubmit={submit}>
      <h2>{setup ? "Create the admin account" : "Sign in"}</h2>
      <div className="row">
        <label className="opt">Email<input name="email" type="email" required /></label>
        <label className="opt">Password<input name="password" type="password" minLength={8} required /></label>
        <button className="primary">{setup ? "Create account" : "Sign in"}</button>
      </div>
      <p className="warn" role="status">{error}</p>
    </form>
  );
}

function NewPipeline({ raw, state, emailOn, onCreated }) {
  const [type, setType] = useState("postgres");
  const [schedule, setSchedule] = useState("");
  const [files, setFiles] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => { if (type === "folder") api("/inbox").then(setFiles, (e) => setError(e.message)); }, [type]);

  async function submit(e) {
    e.preventDefault();
    const form = e.target, f = new FormData(form);
    const source = { type };
    for (const key of ["url", "query", "token", "path", "format", "file", "sheet"]) if (value(f, key)) source[key] = value(f, key);
    try {
      await api("/pipelines", {
        name: value(f, "name"), source,
        project: f.get("useSettings") ? toProject(raw, state) : null,
        schedule: schedule === "custom" ? value(f, "cron") : schedule,
        recipients: value(f, "recipients"), published: Boolean(f.get("published")),
      });
      form.reset(); setError(""); setSchedule("");
      onCreated();
    } catch (err) { setError(err.message); }
  }
  const field = (name, label, props) => <label className="opt grow">{label}<input name={name} {...props} /></label>;

  return (
    <form className="card" onSubmit={submit}>
      <h2>New automated pipeline</h2>
      <div className="row">
        {field("name", "Name", { required: true, placeholder: "Daily sales" })}
        <label className="opt">Source<select value={type} onChange={(e) => setType(e.target.value)}>{Object.entries(TYPES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
      </div>
      <div className="row">
        {(type === "postgres" || type === "mysql") && <>
          {field("url", "Connection address (use a read-only database user)", { type: "password", required: true, placeholder: `${type === "postgres" ? "postgres" : "mysql"}://user:password@host/database` })}
          {field("query", "SELECT query", { required: true, placeholder: "SELECT * FROM sales" })}
        </>}
        {type === "rest" && <>
          {field("url", "API address", { required: true, placeholder: "https://…" })}
          {field("path", "Path to the list (optional)", { placeholder: "data.items" })}
          {field("token", "Bearer token (optional)", { type: "password" })}
        </>}
        {type === "url" && <>
          {field("url", "File address", { required: true, placeholder: "https://…" })}
          <label className="opt">Format<select name="format"><option value="csv">CSV</option><option value="json">JSON</option><option value="xlsx">Excel</option></select></label>
          {field("sheet", "Excel sheet (optional)")}
        </>}
        {type === "folder" && <>
          <label className="opt">File in server-data/inbox<select name="file" required>{files.map((x) => <option key={x}>{x}</option>)}</select></label>
          {field("sheet", "Excel sheet (optional)")}
        </>}
      </div>
      <div className="row">
        <label className="opt">Schedule<select value={schedule} onChange={(e) => setSchedule(e.target.value)}>{SCHEDULES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
        {schedule === "custom" && field("cron", "Cron expression", { required: true, placeholder: "30 8 * * 1-5" })}
        {field("recipients", emailOn ? "Email report to (optional)" : "Email is not set up on the server", { type: "email", multiple: true, disabled: !emailOn })}
      </div>
      <p><label><input type="checkbox" name="useSettings" defaultChecked={!raw.isSample} /> Use my current cleaning steps, formulas, rules, targets and charts</label></p>
      <p><label><input type="checkbox" name="published" /> Let viewers see this dashboard</label></p>
      <button className="primary">Create pipeline</button>
      <p className="warn" role="status">{error}</p>
    </form>
  );
}

function Users({ columns }) {
  const [users, setUsers] = useState([]);
  const [log, setLog] = useState([]);
  const [error, setError] = useState("");
  const load = useCallback(() => Promise.all([api("/users"), api("/audit")]).then(([u, a]) => { setUsers(u); setLog(a); }, (e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  async function add(e) {
    e.preventDefault();
    const form = e.target, f = new FormData(form);
    try {
      await api("/users", { email: value(f, "email"), password: String(f.get("password")), role: f.get("role"), rowColumn: value(f, "rowColumn"), rowValue: value(f, "rowValue") });
      form.reset(); setError(""); load();
    } catch (err) { setError(err.message); }
  }
  async function backup() {
    try {
      const token = JSON.parse(sessionStorage.getItem("session")).token;
      const res = await fetch("/api/backup", { headers: { authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error("Backup failed.");
      download(await res.blob(), "workbench-backup.db");
    } catch (e) { setError(e.message); }
  }
  return (
    <>
      <form className="card" onSubmit={add}>
        <h2>Team accounts</h2>
        <div className="row">
          <label className="opt">Email<input name="email" type="email" required /></label>
          <label className="opt">Password<input name="password" type="password" minLength={8} required /></label>
          <label className="opt">Role<select name="role"><option>viewer</option><option>editor</option><option>admin</option></select></label>
          <label className="opt">Viewer sees only column<input name="rowColumn" list="cols" placeholder="City" /></label>
          <label className="opt">equal to<input name="rowValue" placeholder="Pune" /></label>
          <button className="primary">Add user</button>
        </div>
        <datalist id="cols">{columns.map((c) => <option key={c} value={c} />)}</datalist>
        <ul>
          {users.map((u) => (
            <li key={u.id}>{u.email} ({u.role}{u.row_column && `, only ${u.row_column} = ${u.row_value}`}) <button type="button" onClick={() => api("/users/" + u.id, null, "DELETE").then(load, (e) => setError(e.message))}>Remove</button></li>
          ))}
        </ul>
        <p className="warn" role="status">{error}</p>
      </form>
      <details className="card">
        <summary>Audit log and backup</summary>
        <p><button onClick={backup}>Download database backup</button></p>
        <DataTable head={["Time (UTC)", "User", "Action"]} rows={log.map((a) => [a.at.slice(0, 19).replace("T", " "), a.user, a.action])} />
      </details>
    </>
  );
}

function Pipeline({ p, editor, onChange }) {
  const [snapshot, setSnapshot] = useState(null);
  const [comments, setComments] = useState([]);
  const [history, setHistory] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const guard = (fn) => async (...a) => { try { setMessage(""); await fn(...a); } catch (e) { setMessage(e.message); } finally { setBusy(false); } };

  const open = guard(async () => {
    const [s, c] = await Promise.all([api(`/pipelines/${p.id}/snapshot`), api(`/pipelines/${p.id}/comments`)]);
    setSnapshot(s); setComments(c);
  });
  const run = guard(async () => { setBusy(true); const r = await api(`/pipelines/${p.id}/run`, {}); setMessage(r.message); setSnapshot(null); onChange(); });
  const share = guard(async () => {
    const { token, days } = await api(`/pipelines/${p.id}/share`, { days: 7 });
    const link = `${window.location.origin}${window.location.pathname}#shared=${token}`;
    await navigator.clipboard?.writeText(link).catch(() => {});
    setMessage(`Link valid for ${days} days (anyone with it can view all rows): ${link}`);
  });
  const comment = guard(async (e) => {
    e.preventDefault();
    const form = e.target;
    await api(`/pipelines/${p.id}/comments`, { text: value(new FormData(form), "text") });
    form.reset();
    setComments(await api(`/pipelines/${p.id}/comments`));
  });

  return (
    <div className="card">
      <div className="row between">
        <h2>{p.name}</h2>
        <span className={p.last && !p.last.ok ? "warn" : "muted"}>{p.last ? `${p.last.ok ? "Last run" : "Failed"} ${new Date(p.last.at).toLocaleString("en-IN")}: ${p.last.message}` : "Not run yet"}</span>
      </div>
      <p className="muted">{editor && `${TYPES[p.type]}. `}{p.schedule ? `Schedule: ${SCHEDULES.find((s) => s[0] === p.schedule)?.[1] ?? p.schedule}` : "Manual"}{p.published ? ". Visible to viewers" : ""}</p>
      <div className="row">
        {editor && <button className="primary" disabled={busy} onClick={run}>{busy ? "Running…" : "Run now"}</button>}
        <button onClick={snapshot ? () => setSnapshot(null) : open}>{snapshot ? "Close dashboard" : "Open dashboard"}</button>
        {editor && <>
          <button onClick={guard(async () => setHistory(history ? null : await api(`/pipelines/${p.id}/runs`)))}>Run history</button>
          <button onClick={share}>Create share link</button>
          <button onClick={guard(async () => { await api(`/pipelines/${p.id}/share`, null, "DELETE"); setMessage("All links for this dashboard are switched off."); })}>Revoke links</button>
          <button onClick={guard(async () => { await api(`/pipelines/${p.id}`, null, "DELETE"); onChange(); })}>Delete</button>
        </>}
      </div>
      <p role="status" className="breakable">{message}</p>
      {history && <DataTable head={["Time", "Result", "Message", "Rows", "Quality"]} rows={history.map((r) => [new Date(r.at).toLocaleString("en-IN"), r.ok ? "OK" : "Failed", r.message, r.rows, r.quality])} />}
      {snapshot && (
        <>
          <SnapshotView snapshot={snapshot} theme={document.documentElement.dataset.theme} />
          <form className="card" onSubmit={comment}>
            <h2>Comments</h2>
            <ul>{comments.map((c, i) => <li key={i}><b>{c.author}</b>: {c.text} <span className="muted">({new Date(c.at).toLocaleDateString("en-IN")})</span></li>)}</ul>
            <div className="row"><label className="opt grow">Add a comment<input name="text" maxLength={1000} required /></label><button>Post</button></div>
          </form>
        </>
      )}
    </div>
  );
}

export default function ServerTab({ raw, state }) {
  const { status, user, signIn, setStatus } = useServer();
  const [list, setList] = useState([]);
  const [error, setError] = useState("");
  const load = useCallback(() => api("/pipelines").then((l) => { setList(l); setError(""); }, (e) => { setError(e.message); if (e.message === "Please sign in.") signIn(null); }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (user && status) load(); }, [user, status, load]);

  if (status === null) return <p>Checking for the server…</p>;
  if (status === false) return <div className="card"><h2>The server is not running</h2><p>Automation, login and sharing need the local server. Stop the app, then run <code>npm run dev</code>, which starts both. All other pages work without it.</p></div>;
  if (!user) return <SignIn setup={status.setup} onDone={(s) => { signIn(s); setStatus({ ...status, setup: false }); }} />;
  const editor = user.role !== "viewer";
  return (
    <>
      <div className="row between card"><span>Signed in as <b>{user.email}</b> ({user.role})</span><button onClick={() => signIn(null)}>Sign out</button></div>
      {error && <p className="warn">{error}</p>}
      {list.map((p) => <Pipeline key={p.id} p={p} editor={editor} onChange={load} />)}
      {!list.length && <p className="muted">{editor ? "No pipelines yet. Create one below." : "No dashboards have been shared with you yet."}</p>}
      {editor && <NewPipeline raw={raw} state={state} emailOn={status.email} onCreated={load} />}
      {user.role === "admin" && <Users columns={raw.cols.map((c) => c.name)} />}
    </>
  );
}

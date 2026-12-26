import { useEffect, useMemo, useState } from "react";
import { BarChart3, Columns3, Combine, Download, GitCompare, MessageCircleQuestion, Moon, Presentation, Server, ShieldCheck, Redo2, RotateCcw, Sparkles, Sun, Table2, TrendingUp, Undo2, Upload, Wand2 } from "lucide-react";
import { clean, sampleData } from "./engine.js";
import { buildDataset } from "./dataset.js";
import { applyFormulas } from "./formula.js";
import { readFile } from "./readFile.js";
import { suggestedCharts } from "./lib/charts.js";
import { quality, rawView } from "./lib/quality.js";
import LoadTab from "./components/LoadTab.jsx";
import JoinTab from "./components/JoinTab.jsx";
import CleanTab from "./components/CleanTab.jsx";
import CompareTab from "./components/CompareTab.jsx";
import CustomTab from "./components/CustomTab.jsx";
import AnalyseTab from "./components/AnalyseTab.jsx";
import PivotTab from "./components/PivotTab.jsx";
import ForecastTab from "./components/ForecastTab.jsx";
import AskTab from "./components/AskTab.jsx";
import DashboardTab from "./components/DashboardTab.jsx";
import DesignTab from "./components/DesignTab.jsx";
import ChecksTab from "./components/ChecksTab.jsx";
import ServerTab from "./components/ServerTab.jsx";
import SharedView from "./components/SharedView.jsx";
import ExportTab from "./components/ExportTab.jsx";

const PAGES = [
  ["load", "Load", Upload], ["join", "Join files", Combine], ["clean", "Clean", Wand2], ["compare", "Before and after", GitCompare],
  ["custom", "Customise", Columns3], ["checks", "Data checks", ShieldCheck], ["analyse", "Analyse", Sparkles], ["pivot", "Pivot table", Table2], ["forecast", "Forecast", TrendingUp],
  ["ask", "Ask your data", MessageCircleQuestion], ["dashboard", "Dashboard", BarChart3], ["design", "Final dashboard", Presentation], ["export", "Export", Download], ["server", "Automation and sharing", Server],
];

function start(table, name, isSample, joined = false) {
  const { raw, cfg } = buildDataset(table, name, isSample);
  const data = clean(raw, cfg);
  const present = { cfg, addedRows: [], formulas: [], charts: suggestedCharts(data), filters: { values: {} }, design: null, rules: [], targets: {}, pages: ["Main"], measures: [] };
  return { base: { ...raw, joined }, initial: present, past: [], present, future: [] };
}
function storedTheme() {
  try { const t = localStorage.getItem("theme"); if (t) return t; } catch { /* storage blocked */ }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export default function App() {
  const token = window.location.hash.startsWith("#shared=") ? window.location.hash.slice(8) : null;
  return token ? <SharedView token={token} /> : <Workbench />;
}

function Workbench() {
  const [page, setPage] = useState("load");
  const [doc, setDoc] = useState(() => start(sampleData(), "sales_data.csv", true));
  const [note, setNote] = useState("");
  const [book, setBook] = useState(null); /* the Excel file, kept so another sheet can be chosen */
  const [busy, setBusy] = useState(false);
  const [theme, setTheme] = useState(storedTheme);
  const { base, present, past, future, initial } = doc;
  const { cfg, addedRows, formulas, charts, filters } = present;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("theme", theme); } catch { /* storage blocked */ }
  }, [theme]);

  /* every settings change goes through here so it can be undone */
  const change = (next) => setDoc((d) => ({ ...d, past: [...d.past.slice(-49), d.present], present: { ...d.present, ...next }, future: [] }));
  const undo = () => setDoc((d) => (d.past.length ? { ...d, past: d.past.slice(0, -1), present: d.past[d.past.length - 1], future: [d.present, ...d.future] } : d));
  const redo = () => setDoc((d) => (d.future.length ? { ...d, past: [...d.past, d.present], present: d.future[0], future: d.future.slice(1) } : d));

  const raw = useMemo(() => ({ ...base, rows: [...base.rows, ...addedRows] }), [base, addedRows]);
  const cleaned = useMemo(() => clean(raw, cfg), [raw, cfg]);
  const data = useMemo(() => ({ ...applyFormulas(cleaned, formulas), measures: present.measures }), [cleaned, formulas, present.measures]);
  const scores = useMemo(() => ({ before: quality(cleaned.cols, rawView(raw, cleaned.cols)), after: quality(cleaned.cols, cleaned.rows) }), [raw, cleaned]);

  async function load(file, sheet) {
    setBusy(true);
    setNote("");
    try {
      const { table, note, sheets, sheet: used } = await readFile(file, sheet);
      await new Promise((done) => setTimeout(done, 30)); /* let the loading message paint */
      setDoc(start(table, file.name, false));
      setNote(note);
      setBook(sheets?.length > 1 ? { file, sheets, sheet: used } : null);
      setPage(sheet ? "load" : "clean");
    } catch (e) {
      setNote("Could not read that file. " + e.message);
    } finally {
      setBusy(false);
    }
  }
  function joined(table) {
    setDoc(start(table, "joined_data.csv", false, true));
    setPage("clean");
  }

  return (
    <div className="layout">
      <aside>
        <div className="brand">Raw Data Workbench</div>
        <nav>
          {PAGES.map(([id, label, Icon]) => (
            <button key={id} aria-current={page === id ? "page" : undefined} onClick={() => setPage(id)}>
              <Icon size={16} aria-hidden="true" /> {label}
            </button>
          ))}
        </nav>
      </aside>
      <div className="content">
        <header>
          <div>
            <h1>{PAGES.find((p) => p[0] === page)[1]}</h1>
            <span className="muted">{raw.isSample ? "Example data (made up)" : raw.name} · {data.rows.length.toLocaleString("en-IN")} rows · Quality {scores.after.score}/100</span>
          </div>
          <div className="row">
            <button onClick={undo} disabled={!past.length}><Undo2 size={15} /> Undo</button>
            <button onClick={redo} disabled={!future.length}><Redo2 size={15} /> Redo</button>
            <button onClick={() => change(initial)}><RotateCcw size={15} /> Reset</button>
            <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label="Switch light or dark theme">
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </header>
        {busy && <div className="busy" role="status"><span className="spinner" /> Reading your file…</div>}
        <main>
          {page === "load" && <LoadTab raw={raw} note={note} onFile={load} book={book} onSheet={(sheet) => load(book.file, sheet)} />}
          {page === "join" && <JoinTab raw={raw} onJoin={joined} />}
          {page === "clean" && <CleanTab raw={raw} cfg={cfg} data={cleaned} scores={scores} onChange={(cfg) => change({ cfg })} />}
          {page === "compare" && <CompareTab raw={raw} data={cleaned} />}
          {page === "custom" && <CustomTab raw={raw} data={data} measures={present.measures} onMeasures={(measures) => change({ measures })} formulas={formulas} addedRows={addedRows} onFormulas={(formulas) => change({ formulas })} onRows={(addedRows) => change({ addedRows })} />}
          {page === "checks" && <ChecksTab data={data} rules={present.rules} onRules={(rules) => change({ rules })} />}
          {page === "analyse" && <AnalyseTab raw={raw} cfg={cfg} data={data} />}
          {page === "pivot" && <PivotTab data={data} />}
          {page === "forecast" && <ForecastTab data={data} theme={theme} />}
          {page === "ask" && <AskTab data={data} onAddChart={(c) => { change({ charts: [...charts, c] }); setPage("dashboard"); }} />}
          {page === "dashboard" && <DashboardTab data={data} theme={theme} targets={present.targets} onTargets={(targets) => change({ targets })} pages={present.pages} onPages={(patch) => change(patch)} charts={charts} filters={filters} onCharts={(charts) => change({ charts })} onFilters={(filters) => change({ filters })} />}
          {page === "design" && <DesignTab data={data} name={raw.isSample ? "Sales" : raw.name} charts={charts} filters={filters} design={present.design} onDesign={(design) => change({ design })} />}
          {page === "server" && <ServerTab raw={raw} state={present} />}
          {page === "export" && <ExportTab raw={raw} data={data} state={present} scores={scores} onProject={change} />}
        </main>
      </div>
    </div>
  );
}

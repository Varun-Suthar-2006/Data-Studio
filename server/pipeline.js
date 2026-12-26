import { ADDITIVE_NOT, clean } from "../src/engine.js";
import { buildDataset } from "../src/dataset.js";
import { applyFormulas } from "../src/formula.js";
import { applyProject } from "../src/lib/project.js";
import { quality } from "../src/lib/quality.js";
import { kpisFor } from "../src/lib/kpis.js";
import { findingsFor } from "../src/lib/analysis.js";
import { anomalies, missedTargets, runRules } from "../src/lib/checks.js";

/* Same cleaning as the browser app: table in, finished dashboard data out */
export function process_(table, name, project) {
  const { raw, cfg } = buildDataset(table, name, false);
  let state = { cfg, addedRows: [], formulas: [], charts: [], filters: { values: {} }, design: null, rules: [], targets: {}, pages: ["Main"], measures: [] };
  if (project) state = applyProject(raw, state, project);
  const all = { ...raw, rows: [...raw.rows, ...state.addedRows] };
  const cleaned = clean(all, state.cfg);
  const data = { ...applyFormulas(cleaned, state.formulas), measures: state.measures };
  if (!data.rows.length) throw new Error("No rows are left after cleaning.");
  const rules = runRules(data, state.rules);
  const missed = missedTargets(data, state.targets);
  return {
    name,
    cols: data.cols.map(({ name, type }) => ({ name, type })),
    rows: data.rows.map((r) => [...r]),
    charts: state.charts,
    targets: state.targets,
    pages: state.pages,
    measures: state.measures,
    log: data.log,
    skipped: data.skipped,
    quality: quality(cleaned.cols, cleaned.rows).score,
    kpis: kpisFor(data, ADDITIVE_NOT),
    findings: findingsFor(data),
    anomalies: anomalies(data),
    rules,
    missed,
    alerts: [
      ...rules.filter((r) => r.failed !== 0).map((r) => `Rule: ${r.label}. ${r.message}.`),
      ...missed.map((m) => `${m.label} is ${Math.round(m.value)}, below the target of ${m.target}.`),
      ...data.skipped.map((s) => `Formula not calculated: ${s}`),
    ],
  };
}

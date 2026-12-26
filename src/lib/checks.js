/* Data rules, KPI targets and unusual months. Used by the app and by scheduled runs. */
import { ADDITIVE_NOT, columns, toNum } from "../engine.js";
import { kpisFor } from "./kpis.js";
import { monthly } from "./forecast.js";

export const RULE_OPS = { filled: "must not be empty", unique: "must be unique", min: "must be at least", max: "must be at most", in: "must be one of (comma separated)" };

export function runRules(data, rules = []) {
  return rules.map((rule) => {
    const label = `${rule.column} ${RULE_OPS[rule.op]}${rule.value ? " " + rule.value : ""}`;
    const j = data.cols.findIndex((c) => c.name === rule.column);
    if (j < 0) return { label, failed: null, message: "Column not found" };
    const values = data.rows.map((r) => r[j]);
    let failed = 0;
    if (rule.op === "filled") failed = values.filter((v) => v === null || v === "").length;
    if (rule.op === "unique") failed = values.length - new Set(values).size;
    if (rule.op === "min" || rule.op === "max") {
      const limit = toNum(rule.value);
      if (limit === null) return { label, failed: null, message: "The limit is not a number" };
      failed = values.filter((v) => v !== null && (rule.op === "min" ? Number(v) < limit : Number(v) > limit)).length;
    }
    if (rule.op === "in") {
      const allowed = new Set(String(rule.value).split(",").map((s) => s.trim().toLowerCase()));
      failed = values.filter((v) => v !== null && !allowed.has(String(v).toLowerCase())).length;
    }
    return { label, failed, message: failed ? `${failed} row(s) break this rule` : "Passed" };
  });
}

export function missedTargets(data, targets = {}) {
  return kpisFor(data, ADDITIVE_NOT)
    .filter(([label, value]) => targets[label] > 0 && value !== null && value < targets[label])
    .map(([label, value]) => ({ label, value, target: targets[label] }));
}

/* Months more than 2 standard deviations from the average month */
export function anomalies(data) {
  const { num, date } = columns(data);
  if (!date.length) return [];
  const out = [];
  for (const j of num.filter((j) => !ADDITIVE_NOT.test(data.cols[j].name))) {
    const series = monthly(data, date[0], j, "sum");
    if (series.length < 6) continue;
    const mean = series.reduce((a, p) => a + p.value, 0) / series.length;
    const std = Math.sqrt(series.reduce((a, p) => a + (p.value - mean) ** 2, 0) / (series.length - 1));
    for (const p of series) if (std && Math.abs(p.value - mean) > 2 * std) out.push(`${data.cols[j].name} in ${p.month} is unusually ${p.value > mean ? "high" : "low"} (${Math.round(p.value)}).`);
  }
  return out;
}

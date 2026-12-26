import test from "node:test";
import assert from "node:assert/strict";
import { sampleData } from "../src/engine.js";
import { parseFormula } from "../src/formula.js";
import { process_ } from "../server/pipeline.js";
import { runRules } from "../src/lib/checks.js";

test("sample data is cleaned", () => {
  const r = process_(sampleData(), "sample", null);
  assert.equal(r.rows.length, 240);
  assert.ok(r.quality > 95);
});
test("saved settings add formulas, date parts, rules and targets", () => {
  const project = {
    kind: "workbench-project", cfg: { col: {} },
    formulas: [{ name: "Tax", text: "[Sales] * 0.18" }, { name: "Quarter", datePart: "Quarter", source: "Order Date" }],
    rules: [{ column: "Units", op: "max", value: "5" }], targets: { "Total Sales": 999999999 },
  };
  const r = process_(sampleData(), "sample", project);
  assert.deepEqual(r.cols.slice(-2).map((c) => c.name), ["Tax", "Quarter"]);
  assert.equal(r.rows[0].at(-1), "2026-Q1");
  assert.equal(r.alerts.length, 2);
});
test("rules count failures", () => {
  const data = { cols: [{ name: "a", type: "number" }], rows: [[1], [1], [null], [9]] };
  assert.deepEqual(runRules(data, [{ column: "a", op: "filled" }, { column: "a", op: "unique" }, { column: "a", op: "min", value: "2" }]).map((x) => x.failed), [1, 1, 2]);
});
test("formulas cannot run code", () => {
  assert.throws(() => parseFormula("process.exit()", []));
});

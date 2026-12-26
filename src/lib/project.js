/* A project stores settings, not the file's data, so it can be reused on next month's file */
export function toProject(raw, state) {
  return {
    kind: "workbench-project", version: 1,
    cfg: state.cfg, formulas: state.formulas, charts: state.charts, filters: state.filters, design: state.design, rules: state.rules, targets: state.targets, pages: state.pages, measures: state.measures,
    addedRows: state.addedRows.map((r) => Object.fromEntries(raw.cols.map((c, i) => [c.name, r[i]]))),
  };
}
export function applyProject(raw, state, p) {
  if (p?.kind !== "workbench-project" || !p.cfg?.col) throw new Error("This is not a project file from this app.");
  const col = { ...state.cfg.col };
  for (const c of raw.cols) if (p.cfg.col[c.name]) col[c.name] = { ...col[c.name], ...p.cfg.col[c.name] };
  return {
    ...state,
    cfg: { ...state.cfg, ...p.cfg, col },
    formulas: p.formulas ?? [], charts: p.charts ?? state.charts, filters: p.filters ?? { values: {} }, design: p.design ?? null, rules: p.rules ?? [], targets: p.targets ?? {}, pages: p.pages ?? ["Main"], measures: p.measures ?? [],
    addedRows: (p.addedRows ?? []).map((r) => raw.cols.map((c) => String(r[c.name] ?? ""))),
  };
}

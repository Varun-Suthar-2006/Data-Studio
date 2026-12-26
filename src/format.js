export const fmt = (v) =>
  v === null || v === undefined ? "–" : typeof v === "number" ? v.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : v;

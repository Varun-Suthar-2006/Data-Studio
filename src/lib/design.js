import Chart from "chart.js/auto";
import { ADDITIVE_NOT } from "../engine.js";
import { fmt } from "../format.js";
import { chartConfig, chartTitle, kpisFor, newId, usable } from "./charts.js";

/* The slide is a fixed 1280 x 720 (16:9). Exports are drawn at 1.5x = 1920 x 1080. */
export const W = 1280, H = 720, GRID = 8;
export const THEMES = {
  Light: { bg: "#f3f5f7", card: "#ffffff", fg: "#14212b", muted: "#5b6975", line: "#dde3e8", accent: "#0b7a68" },
  Navy: { bg: "#0f1b2d", card: "#17263d", fg: "#eef3fa", muted: "#9fb0c6", line: "#2a3d5a", accent: "#4cc3ff" },
  Dark: { bg: "#111414", card: "#1b2020", fg: "#eef2f1", muted: "#9aa6a3", line: "#303837", accent: "#45c4ac" },
};
const FONT = "Inter, system-ui, sans-serif";

export const TEMPLATES = ["Overview", "Charts only", "Figures and table"];

export function autoLayout(data, charts, title, theme = "Light", template = "Overview") {
  const M = 24, G = 16;
  const items = [{ id: newId(), kind: "title", x: M, y: M, w: W - 2 * M, h: 56, text: title }];
  if (template === "Figures and table") {
    kpisFor(data, ADDITIVE_NOT).slice(0, 8).forEach(([label], i) => items.push({ id: newId(), kind: "kpi", label, x: M + (i % 4) * 312, y: 96 + Math.floor(i / 4) * 112, w: 296, h: 96 }));
    items.push({ id: newId(), kind: "table", x: M, y: 328, w: W - 2 * M, h: H - 328 - M });
    return { theme, items };
  }
  const kpis = template === "Charts only" ? [] : kpisFor(data, ADDITIVE_NOT).slice(0, 5);
  const kw = (W - 2 * M - G * (kpis.length - 1)) / kpis.length;
  kpis.forEach(([label], i) => items.push({ id: newId(), kind: "kpi", label, x: Math.round(M + i * (kw + G)), y: 96, w: Math.round(kw), h: 96 }));
  const list = charts.filter((c) => usable(data, c)).slice(0, 6);
  if (list.length) {
    const cols = list.length <= 2 ? list.length : list.length === 4 ? 2 : 3;
    const rows = Math.ceil(list.length / cols);
    const top = template === "Charts only" ? 96 : 208, ch = (H - M - top - G * (rows - 1)) / rows;
    list.forEach((c, i) => {
      const inRow = Math.min(cols, list.length - Math.floor(i / cols) * cols);
      const cw = (W - 2 * M - G * (inRow - 1)) / inRow; /* a short last row stretches to fill the width */
      items.push({ id: newId(), kind: "chart", chartId: c.id, x: Math.round(M + (i % cols) * (cw + G)), y: Math.round(top + Math.floor(i / cols) * (ch + G)), w: Math.round(cw), h: Math.round(ch) });
    });
  }
  return { theme, items };
}

function fit(ctx, text, max) {
  let t = String(text);
  if (ctx.measureText(t).width <= max) return t;
  while (t && ctx.measureText(t + "…").width > max) t = t.slice(0, -1);
  return t + "…";
}

/* Draws one item. The editor and the export use this same function, so they match. */
export function drawItem(canvas, item, { data, charts, theme }, scale) {
  const t = THEMES[theme] ?? THEMES.Light;
  const { w, h } = item;
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.textBaseline = "middle";

  if (item.kind === "title") {
    ctx.fillStyle = t.accent;
    ctx.fillRect(0, 10, 6, h - 20);
    ctx.fillStyle = t.fg;
    ctx.font = `700 ${Math.min(34, h * 0.6)}px ${FONT}`;
    ctx.fillText(fit(ctx, item.text, w - 20), 18, h / 2);
    return;
  }
  if (item.kind === "text") {
    ctx.fillStyle = t.fg;
    ctx.font = `400 15px ${FONT}`;
    let y = 12;
    for (const paragraph of String(item.text).split("\n")) {
      let line = "";
      for (const word of paragraph.split(" ")) {
        const next = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(next).width > w - 16) { ctx.fillText(line, 8, y); y += 22; line = word; }
        else line = next;
      }
      ctx.fillText(fit(ctx, line, w - 16), 8, y);
      y += 22;
    }
    return;
  }

  ctx.fillStyle = t.card;
  ctx.strokeStyle = t.line;
  ctx.beginPath();
  ctx.roundRect(0.5, 0.5, w - 1, h - 1, 10);
  ctx.fill();
  ctx.stroke();

  if (item.kind === "kpi") {
    const found = kpisFor(data, ADDITIVE_NOT).find((k) => k[0] === item.label);
    ctx.fillStyle = t.muted;
    ctx.font = `500 13px ${FONT}`;
    ctx.fillText(fit(ctx, item.label, w - 28), 14, h * 0.28);
    const value = found ? String(fmt(found[1])) : "Not available";
    let size = Math.min(34, h * 0.4);
    do { ctx.font = `700 ${size}px ${FONT}`; size -= 1; } while (ctx.measureText(value).width > w - 28 && size > 10);
    ctx.fillStyle = t.fg;
    ctx.fillText(value, 14, h * 0.66);
    return;
  }

  if (item.kind === "table") {
    const names = data.cols.slice(0, 8), cw = (w - 28) / names.length, fitRows = Math.max(0, Math.floor((h - 40) / 24));
    ctx.font = `600 13px ${FONT}`;
    ctx.fillStyle = t.muted;
    names.forEach((c, j) => ctx.fillText(fit(ctx, c.name, cw - 8), 14 + j * cw, 20));
    ctx.font = `400 13px ${FONT}`;
    ctx.fillStyle = t.fg;
    data.rows.slice(0, fitRows).forEach((r, i) => names.forEach((_, j) => ctx.fillText(fit(ctx, fmt(r[j]), cw - 8), 14 + j * cw, 46 + i * 24)));
    return;
  }

  const chart = charts.find((c) => c.id === item.chartId);
  ctx.fillStyle = t.fg;
  ctx.font = `600 15px ${FONT}`;
  if (!chart || !usable(data, chart)) { ctx.fillText("Chart not available", 14, 22); return; }
  ctx.fillText(fit(ctx, chartTitle(chart), w - 28), 14, 22);
  const inner = document.createElement("canvas");
  inner.width = Math.max(50, w - 24);
  inner.height = Math.max(50, h - 46);
  Chart.defaults.color = t.muted;
  Chart.defaults.borderColor = t.line;
  const { pick, ...config } = chartConfig(data, chart);
  config.options = { ...config.options, responsive: false, events: [], devicePixelRatio: scale };
  const instance = new Chart(inner, config);
  ctx.drawImage(inner, 12, 38, Math.max(50, w - 24), Math.max(50, h - 46));
  instance.destroy();
}

export function renderSlide(design, context) {
  const scale = 1.5;
  const slide = document.createElement("canvas");
  slide.width = W * scale;
  slide.height = H * scale;
  const ctx = slide.getContext("2d");
  ctx.fillStyle = (THEMES[design.theme] ?? THEMES.Light).bg;
  ctx.fillRect(0, 0, slide.width, slide.height);
  for (const item of design.items) {
    const c = document.createElement("canvas");
    drawItem(c, item, { ...context, theme: design.theme }, scale);
    ctx.drawImage(c, item.x * scale, item.y * scale);
  }
  return slide;
}

export function countOverlaps(items) {
  let n = 0;
  items.forEach((a, i) => items.slice(i + 1).forEach((b) => {
    if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) n++;
  }));
  return n;
}

export const clamp = (item) => {
  const w = Math.min(W, Math.max(80, item.w)), h = Math.min(H, Math.max(40, item.h));
  return { ...item, w, h, x: Math.min(W - w, Math.max(0, item.x)), y: Math.min(H - h, Math.max(0, item.y)) };
};

/* Align to the slide when one item is selected, otherwise to the selection */
export function align(items, ids, how) {
  const picked = items.filter((i) => ids.includes(i.id));
  if (!picked.length) return items;
  const one = picked.length === 1;
  const left = one ? 0 : Math.min(...picked.map((i) => i.x)), right = one ? W : Math.max(...picked.map((i) => i.x + i.w));
  const top = one ? 0 : Math.min(...picked.map((i) => i.y)), bottom = one ? H : Math.max(...picked.map((i) => i.y + i.h));
  const moved = new Map();
  if (how === "spreadX" || how === "spreadY") {
    const [pos, size] = how === "spreadX" ? ["x", "w"] : ["y", "h"];
    const sorted = [...picked].sort((a, b) => a[pos] - b[pos]);
    if (sorted.length < 3) return items;
    const [from, to] = how === "spreadX" ? [left, right] : [top, bottom];
    const gap = (to - from - sorted.reduce((s, i) => s + i[size], 0)) / (sorted.length - 1);
    let at = from;
    for (const i of sorted) { moved.set(i.id, { [pos]: Math.round(at) }); at += i[size] + gap; }
  } else if (how === "size") {
    for (const i of picked) moved.set(i.id, { w: picked[0].w, h: picked[0].h });
  } else {
    for (const i of picked) {
      moved.set(i.id, {
        left: { x: left }, right: { x: right - i.w }, center: { x: Math.round((left + right - i.w) / 2) },
        top: { y: top }, bottom: { y: bottom - i.h }, middle: { y: Math.round((top + bottom - i.h) / 2) },
      }[how]);
    }
  }
  return items.map((i) => (moved.has(i.id) ? clamp({ ...i, ...moved.get(i.id) }) : i));
}

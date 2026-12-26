import { useEffect, useMemo, useRef, useState } from "react";
import { AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignStartHorizontal, AlignStartVertical, LayoutGrid, Maximize, Trash2 } from "lucide-react";
import { ADDITIVE_NOT } from "../engine.js";
import { applyFilters } from "../lib/filters.js";
import { chartTitle, kpisFor, newId, usable } from "../lib/charts.js";
import { GRID, H, TEMPLATES, THEMES, W, align, autoLayout, clamp, countOverlaps, drawItem, renderSlide } from "../lib/design.js";
import { download } from "../lib/files.js";

function Item({ item, context, selected, onPointerDown }) {
  const canvas = useRef(null);
  const { data, charts, theme, fonts } = context;
  useEffect(() => {
    drawItem(canvas.current, item, { data, charts, theme }, 2);
  }, [item.w, item.h, item.text, item.label, item.chartId, data, charts, theme, fonts]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={selected ? "item selected" : "item"} style={{ left: item.x, top: item.y, width: item.w, height: item.h }} onPointerDown={(e) => onPointerDown(e, item, "move")}>
      <canvas ref={canvas} style={{ width: "100%", height: "100%" }} />
      {selected && <span className="handle" onPointerDown={(e) => onPointerDown(e, item, "resize")} />}
    </div>
  );
}

export default function DesignTab({ data: all, name, charts, filters, design: saved, onDesign }) {
  const view = useMemo(() => applyFilters(all, filters), [all, filters]);
  const data = view.data;
  const title = `${name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ")} dashboard`;
  const automatic = useMemo(() => autoLayout(data, charts, title), [data, charts, title]);
  const design = saved ?? automatic;

  const [selected, setSelected] = useState([]);
  const [live, setLive] = useState(null); /* items while dragging */
  const [scale, setScale] = useState(1);
  const [fonts, setFonts] = useState(false);
  const [message, setMessage] = useState("");
  const frame = useRef(null);
  const items = live ?? design.items;
  const theme = THEMES[design.theme] ?? THEMES.Light;
  const context = { data, charts, theme: design.theme, fonts };
  const picked = items.filter((i) => selected.includes(i.id));
  const save = (next) => onDesign({ ...design, items: next });

  useEffect(() => { document.fonts?.ready.then(() => setFonts(true)); }, []);
  useEffect(() => {
    const resize = () => {
      const el = frame.current;
      const full = document.fullscreenElement === el;
      setScale(full ? Math.min(window.innerWidth / W, window.innerHeight / H) : el.clientWidth / W);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(frame.current);
    document.addEventListener("fullscreenchange", resize);
    return () => { observer.disconnect(); document.removeEventListener("fullscreenchange", resize); };
  }, []);

  function startDrag(e, item, mode) {
    e.stopPropagation();
    e.preventDefault();
    frame.current.focus({ preventScroll: true });
    if (e.shiftKey) {
      setSelected((s) => (s.includes(item.id) ? s.filter((id) => id !== item.id) : [...s, item.id]));
      return;
    }
    const ids = selected.includes(item.id) && mode === "move" ? selected : [item.id];
    setSelected(ids);
    const x0 = e.clientX, y0 = e.clientY, start = design.items;
    let latest = null;
    const snap = (v) => Math.round(v / GRID) * GRID;
    const move = (ev) => {
      const dx = (ev.clientX - x0) / scale, dy = (ev.clientY - y0) / scale;
      if (!latest && Math.abs(dx) + Math.abs(dy) < 4) return;
      latest = start.map((i) => {
        if (!ids.includes(i.id)) return i;
        return clamp(mode === "move" ? { ...i, x: snap(i.x + dx), y: snap(i.y + dy) } : { ...i, w: snap(i.w + dx), h: snap(i.h + dy) });
      });
      setLive(latest);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (latest) save(latest); /* one undo step for the whole drag */
      setLive(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  function onKey(e) {
    if (!selected.length) return;
    const step = e.shiftKey ? GRID : 1;
    const nudge = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (nudge) {
      e.preventDefault();
      save(design.items.map((i) => (selected.includes(i.id) ? clamp({ ...i, x: i.x + nudge[0], y: i.y + nudge[1] }) : i)));
    }
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(); }
  }
  function remove() {
    save(design.items.filter((i) => !selected.includes(i.id)));
    setSelected([]);
  }
  function add(item) {
    const next = clamp({ id: newId(), x: 480, y: 280, ...item });
    save([...design.items, next]);
    setSelected([next.id]);
  }

  async function exportAs(kind) {
    setMessage("Preparing the file…");
    try {
      await document.fonts?.ready;
      const slide = renderSlide(design, { data, charts });
      if (kind === "png") {
        const blob = await new Promise((done) => slide.toBlob(done, "image/png"));
        download(blob, "final_dashboard.png");
      } else {
        const { jsPDF } = await import("jspdf");
        const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: [338.667, 190.5] });
        pdf.addImage(slide.toDataURL("image/png"), "PNG", 0, 0, 338.667, 190.5, undefined, "FAST");
        pdf.save("final_dashboard.pdf");
      }
      setMessage("File created.");
    } catch (e) {
      setMessage("Could not create the file. " + e.message);
    }
  }

  const overlaps = countOverlaps(items);
  const aligns = [
    ["left", "Align left", AlignStartVertical], ["center", "Align centre", AlignCenterVertical], ["right", "Align right", AlignEndVertical],
    ["top", "Align top", AlignStartHorizontal], ["middle", "Align middle", AlignCenterHorizontal], ["bottom", "Align bottom", AlignEndHorizontal],
  ];
  const one = picked.length === 1 ? picked[0] : null;

  return (
    <>
      <div className="card">
        <div className="row">
          <button className="primary" onClick={() => { onDesign(autoLayout(data, charts, title, design.theme)); setSelected([]); }}><LayoutGrid size={14} /> Auto arrange</button>
          <label className="opt">Template
            <select value="" onChange={(e) => { if (e.target.value) { onDesign(autoLayout(data, charts, title, design.theme, e.target.value)); setSelected([]); } }}>
              <option value="">Choose…</option>
              {TEMPLATES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label className="opt">Theme
            <select value={design.theme} onChange={(e) => onDesign({ ...design, theme: e.target.value })}>{Object.keys(THEMES).map((t) => <option key={t}>{t}</option>)}</select>
          </label>
          <label className="opt">Add chart
            <select value="" onChange={(e) => e.target.value && add({ kind: "chart", chartId: e.target.value, w: 400, h: 240 })}>
              <option value="">Choose…</option>
              {charts.filter((c) => usable(data, c)).map((c) => <option key={c.id} value={c.id}>{chartTitle(c)}</option>)}
            </select>
          </label>
          <label className="opt">Add figure
            <select value="" onChange={(e) => e.target.value && add({ kind: "kpi", label: e.target.value, w: 240, h: 96 })}>
              <option value="">Choose…</option>
              {kpisFor(data, ADDITIVE_NOT).map(([k]) => <option key={k}>{k}</option>)}
            </select>
          </label>
          <button onClick={() => add({ kind: "text", text: "Type your insight here", w: 320, h: 80 })}>Add note</button>
          <button onClick={() => add({ kind: "table", x: 320, w: 640, h: 240 })}>Add table</button>
        </div>
        <div className="row toolbar">
          {aligns.map(([how, label, Icon]) => (
            <button key={how} title={label} aria-label={label} disabled={!picked.length} onClick={() => save(align(design.items, selected, how))}><Icon size={15} /></button>
          ))}
          <button disabled={picked.length < 3} onClick={() => save(align(design.items, selected, "spreadX"))}>Space across</button>
          <button disabled={picked.length < 3} onClick={() => save(align(design.items, selected, "spreadY"))}>Space down</button>
          <button disabled={picked.length < 2} onClick={() => save(align(design.items, selected, "size"))}>Same size</button>
          <button disabled={!picked.length} onClick={remove}><Trash2 size={14} /> Delete</button>
        </div>
        {one && (one.kind === "title" || one.kind === "text") && (
          <label className="opt">{one.kind === "title" ? "Title text" : "Note text"}
            <textarea rows={one.kind === "title" ? 1 : 3} value={one.text} onChange={(e) => save(design.items.map((i) => (i.id === one.id ? { ...i, text: e.target.value } : i)))} />
          </label>
        )}
        <p className="muted">Drag to move, drag the corner to resize, and Shift-click to select several. With one item selected, align uses the whole slide.</p>
        {view.text && <p className="warn">Dashboard filters are applied: {view.text}</p>}
        {overlaps > 0 && <p className="warn">{overlaps} overlapping pair(s). Move them apart or use Auto arrange.</p>}
      </div>

      <div className="stage" ref={frame} tabIndex={0} onKeyDown={onKey} onPointerDown={() => setSelected([])} aria-label="16 by 9 dashboard canvas">
        <div className="slide" style={{ width: W, height: H, background: theme.bg, transform: `scale(${scale})` }}>
          {items.map((i) => <Item key={i.id} item={i} context={context} selected={selected.includes(i.id)} onPointerDown={startDrag} />)}
        </div>
      </div>

      <div className="card">
        <h2>Final submission</h2>
        <div className="row">
          <button className="primary" onClick={() => exportAs("pdf")}>Download PDF (16:9)</button>
          <button onClick={() => exportAs("png")}>Download PNG (1920 × 1080)</button>
          <button onClick={() => { setSelected([]); frame.current.requestFullscreen?.(); }}><Maximize size={14} /> Present full screen</button>
        </div>
        <p role="status">{message}</p>
      </div>
    </>
  );
}

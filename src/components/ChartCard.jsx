import { useEffect, useRef } from "react";
import Chart from "chart.js/auto";
import { ArrowLeft, ArrowRight, GripVertical, Maximize2, Minimize2, X } from "lucide-react";
import { COLORS, chartConfig, chartTitle } from "../lib/charts.js";

export default function ChartCard({ data, chart, theme, onUpdate, onRemove, onMove, onDrag, onDropOn, onDrill, pages = [], page }) {
  const canvas = useRef(null);
  const drill = useRef(onDrill);
  drill.current = onDrill; /* always the latest handler without redrawing the chart */
  useEffect(() => {
    const css = getComputedStyle(document.documentElement);
    Chart.defaults.color = css.getPropertyValue("--muted").trim();
    Chart.defaults.borderColor = css.getPropertyValue("--line").trim();
    const { pick, ...config } = chartConfig(data, chart);
    config.options.onClick = (_, hits) => hits.length && drill.current(pick(hits[0].index));
    const instance = new Chart(canvas.current, config);
    return () => instance.destroy();
  }, [data, chart, theme]); // eslint-disable-line react-hooks/exhaustive-deps
  const title = chartTitle(chart);
  return (
    <div className={chart.wide ? "card wide" : "card"} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onDropOn(); }}>
      <div className="row tools">
        <span className="grip" draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", chart.id); onDrag(); }} title="Drag to move"><GripVertical size={16} /></span>
        <input className="title" aria-label="Chart title" key={chart.title} defaultValue={title}
          onBlur={(e) => e.target.value !== title && onUpdate({ title: e.target.value.trim() })}
          onKeyDown={(e) => e.key === "Enter" && e.target.blur()} />
        <select aria-label="Chart colour" value={chart.color} onChange={(e) => onUpdate({ color: e.target.value })}>
          {COLORS.map((c, i) => <option key={c} value={c}>{["Blue", "Teal", "Amber", "Green", "Violet", "Red", "Pink", "Orange"][i]}</option>)}
        </select>
        {pages.length > 1 && <select aria-label="Move to page" value={page} onChange={(e) => onUpdate({ page: e.target.value })}>{pages.map((p) => <option key={p}>{p}</option>)}</select>}
        <button aria-label="Move earlier" onClick={() => onMove(-1)}><ArrowLeft size={14} /></button>
        <button aria-label="Move later" onClick={() => onMove(1)}><ArrowRight size={14} /></button>
        <button aria-label={chart.wide ? "Make smaller" : "Make larger"} onClick={() => onUpdate({ wide: !chart.wide })}>{chart.wide ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</button>
        <button aria-label="Remove chart" onClick={onRemove}><X size={14} /></button>
      </div>
      <div className={chart.wide ? "chart tall" : "chart"}><canvas ref={canvas} role="img" aria-label={title} /></div>
    </div>
  );
}

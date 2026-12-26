import { useEffect, useRef, useState } from "react";
import Chart from "chart.js/auto";
import { columns } from "../engine.js";
import { forecast, monthly } from "../lib/forecast.js";
import { fmt } from "../format.js";
import DataTable from "./DataTable.jsx";

export default function ForecastTab({ data, theme }) {
  const { num, date } = columns(data);
  const names = data.cols.map((c) => c.name);
  const [form, setForm] = useState({ date: "", value: "", calc: "sum", ahead: 3, skipLast: false });
  const canvas = useRef(null);
  const dates = date.map((j) => names[j]), numbers = num.map((j) => names[j]);
  const d = dates.includes(form.date) ? form.date : dates[0];
  const v = numbers.includes(form.value) ? form.value : numbers.find((n) => /sales|revenue|amount|profit/i.test(n)) ?? numbers[0];
  const all = d && v ? monthly(data, names.indexOf(d), names.indexOf(v), form.calc) : [];
  const series = form.skipLast ? all.slice(0, -1) : all;
  const result = forecast(series, Number(form.ahead));
  const key = JSON.stringify([series, result?.future]);

  useEffect(() => {
    if (!canvas.current || !result) return;
    const css = getComputedStyle(document.documentElement);
    Chart.defaults.color = css.getPropertyValue("--muted").trim();
    Chart.defaults.borderColor = css.getPropertyValue("--line").trim();
    const last = series[series.length - 1].value;
    const chart = new Chart(canvas.current, {
      type: "line",
      data: {
        labels: [...series, ...result.future].map((p) => p.month),
        datasets: [
          { label: "Actual", data: series.map((p) => p.value), borderColor: "#2a78d6", backgroundColor: "#2a78d6" },
          { label: "Forecast", data: [...Array(series.length - 1).fill(null), last, ...result.future.map((p) => p.value)], borderColor: "#eda100", backgroundColor: "#eda100", borderDash: [6, 4] },
        ],
      },
      options: { maintainAspectRatio: false, animation: false },
    });
    return () => chart.destroy();
  }, [key, theme]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!d || !v) return <div className="card"><p>A forecast needs one date column and one number column.</p></div>;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  return (
    <>
      <div className="card">
        <div className="row">
          <label className="opt">Date<select value={d} onChange={set("date")}>{dates.map((n) => <option key={n}>{n}</option>)}</select></label>
          <label className="opt">Value<select value={v} onChange={set("value")}>{numbers.map((n) => <option key={n}>{n}</option>)}</select></label>
          <label className="opt">Monthly<select value={form.calc} onChange={set("calc")}><option value="sum">Total</option><option value="mean">Average</option></select></label>
          <label className="opt">Months ahead<select value={form.ahead} onChange={set("ahead")}><option>3</option><option>6</option><option>12</option></select></label>
          <label><input type="checkbox" checked={form.skipLast} onChange={(e) => setForm({ ...form, skipLast: e.target.checked })} /> Last month is incomplete</label>
        </div>
        {!result && <p className="warn">At least 4 months of data are needed.</p>}
      </div>
      {result && (
        <>
          <div className="card">
            <div className="chart tall"><canvas ref={canvas} role="img" aria-label={`Forecast of ${v}`} /></div>
            <p>Trend: {result.slope >= 0 ? "rising" : "falling"} by about {fmt(Math.abs(result.slope))} a month. The line missed past months by {fmt(result.error)} on average.</p>
            <p className="muted">{result.seasonal ? "A straight-line trend adjusted for the usual pattern of each month." : "A straight-line estimate. Seasonal patterns are used only with 24 months or more."} It cannot predict one-off events.</p>
          </div>
          <div className="card"><h2>Forecast values</h2><DataTable head={["Month", `Estimated ${v}`]} rows={result.future.map((p) => [p.month, p.value])} /></div>
        </>
      )}
    </>
  );
}

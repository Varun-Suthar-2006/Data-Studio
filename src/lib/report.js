import Chart from "chart.js/auto";
import { ADDITIVE_NOT } from "../engine.js";
import { fmt } from "../format.js";
import { chartConfig, chartTitle, kpisFor, usable } from "./charts.js";
import { findingsFor } from "./analysis.js";

/* The built-in PDF font has no rupee sign or non-Latin letters */
const plain = (s) => String(s).replace(/₹/g, "Rs ").replace(/[–—]/g, "-").replace(/[^\x20-\xFF]/g, "?");

function chartImage(data, chart) {
  const canvas = document.createElement("canvas");
  canvas.width = 900; canvas.height = 420;
  Chart.defaults.color = "#333"; Chart.defaults.borderColor = "#ddd";
  const config = chartConfig(data, chart);
  config.options = { ...config.options, responsive: false, devicePixelRatio: 1 };
  const instance = new Chart(canvas, config);
  const image = canvas.toDataURL("image/png");
  instance.destroy();
  return image;
}

export async function makeReport({ name, data, log, before, after, charts, filterText }) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  let y = 18;
  const room = (h) => { if (y + h > 285) { pdf.addPage(); y = 18; } };
  const write = (text, size = 10, bold = false) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
    for (const line of pdf.splitTextToSize(plain(text), 180)) { room(size / 2); pdf.text(line, 15, y); y += size / 2; }
  };
  const heading = (t) => { y += 4; room(20); write(t, 13, true); y += 1; };

  write("Data analysis report", 18, true);
  write(`File: ${name}. Rows after cleaning: ${data.rows.length}. Date: ${new Date().toLocaleDateString("en-IN")}.`);
  if (filterText) write(`Filters applied to totals, findings and charts: ${filterText}`);
  heading("Data quality score");
  write(`Before cleaning: ${before.score}/100. After cleaning: ${after.score}/100. Filled values are estimates.`);
  heading("Cleaning steps");
  (log.length ? log : ["Nothing needed changing."]).forEach((l) => write(`- ${l}`));
  heading("Key figures");
  kpisFor(data, ADDITIVE_NOT).forEach(([k, v]) => write(`${k}: ${fmt(v)}`));
  heading("Findings");
  findingsFor(data).forEach((f) => write(`- ${f}`));
  for (const c of charts.filter((c) => usable(data, c))) {
    room(96);
    heading(chartTitle(c));
    pdf.addImage(chartImage(data, c), "PNG", 15, y, 180, 84, undefined, "FAST");
    y += 86;
  }
  pdf.save("data_report.pdf");
}

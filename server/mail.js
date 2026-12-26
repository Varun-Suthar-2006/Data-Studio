import nodemailer from "nodemailer";
import Papa from "papaparse";
import { safe } from "../src/lib/files.js";
import { fmt } from "../src/format.js";

export const mailReady = () => Boolean(process.env.SMTP_URL);

export async function sendMail(to, subject, text, attachments = []) {
  if (!mailReady()) throw new Error("Email is not set up. Set SMTP_URL in the .env file.");
  await nodemailer.createTransport(process.env.SMTP_URL).sendMail({ from: process.env.MAIL_FROM || "workbench@localhost", to, subject, text, attachments });
}
export function report(name, result) {
  const list = (title, items) => (items.length ? `\n${title}\n${items.map((i) => "- " + i).join("\n")}\n` : "");
  const text = `${name}\nRows: ${result.rows.length}. Quality score: ${result.quality}/100.\n`
    + list("Alerts", result.alerts)
    + list("Key figures", result.kpis.map(([k, v]) => `${k}: ${fmt(v)}`))
    + list("Unusual months", result.anomalies)
    + list("Findings", result.findings);
  const csv = Papa.unparse({ fields: result.cols.map((c) => safe(c.name)), data: result.rows.map((r) => r.map(safe)) });
  return { text, attachments: [{ filename: "cleaned_data.csv", content: "\ufeff" + csv }] };
}

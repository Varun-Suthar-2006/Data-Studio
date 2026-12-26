import { useState } from "react";
import { columns } from "../engine.js";
import { ask } from "../lib/ask.js";
import { COLORS, newId } from "../lib/charts.js";
import { useServer, api, aiSummary } from "../api.js";
import DataTable from "./DataTable.jsx";

export default function AskTab({ data, onAddChart }) {
  const [text, setText] = useState("");
  const [asked, setAsked] = useState("");
  const { status, user } = useServer();
  const [ai, setAi] = useState("");
  async function askModel() {
    setAi("Thinking…");
    try {
      setAi((await api("/ai", { question: text || "Summarise the most important points and suggest next steps.", summary: aiSummary(data) })).answer);
    } catch (e) { setAi(e.message); }
  }
  const { num, cat } = columns(data);
  const v = data.cols[num[0]]?.name, g = data.cols[cat[0]]?.name;
  const main = num.map((j) => data.cols[j].name).find((n) => /sales|revenue|amount|profit/i.test(n)) ?? v;
  const examples = main && g ? [`Which ${g} has the highest ${main}?`, `Average ${main} by ${g}`, `Total ${main}`, `${main} by month`] : ["How many rows?"];
  const result = asked ? ask(data, asked) : null;
  const run = (q) => { setText(q); setAsked(q); };

  return (
    <>
      <form className="card" onSubmit={(e) => { e.preventDefault(); setAsked(text); }}>
        <h2>Ask a question</h2>
        <p className="muted">This matches keywords: column names, values such as a city, and words like total, average, highest or by.</p>
        <div className="row">
          <label className="opt grow">Question<input value={text} onChange={(e) => setText(e.target.value)} placeholder={examples[0]} /></label>
          <button className="primary">Answer</button>
          {status?.ai && user && user.role !== "viewer" && <button type="button" onClick={askModel}>Ask AI</button>}
        </div>
        <div className="row chips">{examples.map((x) => <button type="button" key={x} onClick={() => run(x)}>{x}</button>)}</div>
      </form>
      {ai && <div className="card" role="status"><h2>AI answer</h2><p className="pre">{ai}</p><p className="muted">Only column names, figures, findings and common values were sent. Check the answer against your data.</p></div>}
      {asked && (
        <div className="card" role="status">
          {result ? <p className="answer">{result.answer}</p> : <p className="warn">I could not match that. Include a number column name, or ask "how many".</p>}
          {result?.chart && <button onClick={() => onAddChart({ ...result.chart, id: newId(), color: COLORS[0], title: "", wide: false })}>Add as chart to dashboard</button>}
          {result?.rows && <DataTable head={result.head} rows={result.rows} />}
        </div>
      )}
    </>
  );
}

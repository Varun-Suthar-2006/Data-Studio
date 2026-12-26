/* Safe formula parser: [Column names], numbers, + - * / and brackets. No eval. */
export function parseFormula(text, names) {
  const tokens = [];
  const re = /\s*(?:\[([^\]]+)\]|(\d+(?:\.\d+)?|\.\d+)|([-+*/()]))/y;
  const src = text.trim();
  while (re.lastIndex < src.length) {
    const at = re.lastIndex;
    const m = re.exec(src);
    if (!m) throw new Error(`Cannot read "${src.slice(at).trim().slice(0, 15)}". Put column names in [square brackets].`);
    if (m[1] !== undefined) {
      if (!names.includes(m[1])) throw new Error(`There is no number column called "${m[1]}".`);
      tokens.push({ col: m[1] });
    } else if (m[2] !== undefined) tokens.push({ num: Number(m[2]) });
    else tokens.push({ op: m[3] });
  }
  let i = 0;
  const is = (...ops) => tokens[i] && ops.includes(tokens[i].op);
  function sum() {
    let a = product();
    while (is("+", "-")) a = { op: tokens[i++].op, a, b: product() };
    return a;
  }
  function product() {
    let a = unary();
    while (is("*", "/")) a = { op: tokens[i++].op, a, b: unary() };
    return a;
  }
  function unary() {
    if (is("-")) { i++; return { op: "-", a: { num: 0 }, b: unary() }; }
    const t = tokens[i++];
    if (!t) throw new Error("The formula is incomplete.");
    if (t.op === "(") {
      const inside = sum();
      if (!is(")")) throw new Error("A closing bracket is missing.");
      i++;
      return inside;
    }
    if (t.op) throw new Error(`Unexpected "${t.op}".`);
    return t;
  }
  const tree = sum();
  if (i < tokens.length) throw new Error("Add an operator between the values.");
  return tree;
}

function evaluate(node, get) {
  if ("num" in node) return node.num;
  if ("col" in node) return get(node.col);
  const a = evaluate(node.a, get), b = evaluate(node.b, get);
  if (a === null || b === null) return null;
  const v = node.op === "+" ? a + b : node.op === "-" ? a - b : node.op === "*" ? a * b : b === 0 ? null : a / b;
  return v === null || !Number.isFinite(v) ? null : v;
}

export const DATE_PARTS = ["Year", "Quarter", "Month", "Weekday"];
export function datePart(value, part) {
  if (!value) return null;
  if (part === "Year") return value.slice(0, 4);
  if (part === "Month") return value.slice(0, 7);
  if (part === "Quarter") return `${value.slice(0, 4)}-Q${Math.ceil(Number(value.slice(5, 7)) / 3)}`;
  return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(value + "T00:00:00Z").getUTCDay()];
}

/* Adds calculated columns to cleaned data. A formula that no longer fits is skipped and reported. */
export function applyFormulas(data, formulas) {
  const cols = [...data.cols];
  const rows = data.rows.map((r) => [...r]);
  const skipped = [];
  const applied = [];
  for (const f of formulas) {
    try {
      if (f.datePart) {
        const from = cols.findIndex((c) => c.name === f.source && c.type === "date");
        if (from < 0) throw new Error(`there is no date column called "${f.source}"`);
        if (cols.some((c) => c.name === f.name)) throw new Error("a column with this name already exists");
        rows.forEach((r) => r.push(datePart(r[from], f.datePart)));
        cols.push({ name: f.name, type: "category", calculated: true });
        applied.push({ name: f.name, part: f.datePart, source: f.source });
        continue;
      }
      const numbers = cols.filter((c) => c.type === "number").map((c) => c.name);
      const tree = parseFormula(f.text, numbers);
      const index = Object.fromEntries(cols.map((c, j) => [c.name, j]));
      if (f.name in index) throw new Error("a column with this name already exists");
      rows.forEach((r) => r.push(evaluate(tree, (n) => r[index[n]])));
      cols.push({ name: f.name, type: "number", calculated: true });
      applied.push({ name: f.name, tree });
    } catch (e) {
      skipped.push(`${f.name}: ${e.message}`);
    }
  }
  return { ...data, cols, rows, skipped, applied };
}

function toPython(node) {
  if ("num" in node) return String(node.num);
  if ("col" in node) return `df[${JSON.stringify(node.col)}]`;
  return `(${toPython(node.a)} ${node.op} ${toPython(node.b)})`;
}

/* Adds hand-entered rows and calculated columns to the generated pandas script */
export function extendScript(script, raw, addedRows, applied) {
  if (addedRows.length) {
    const records = addedRows.map((r) => Object.fromEntries(raw.cols.map((c, i) => [c.name, r[i]])));
    script = script.replace("MISSING = {", `# rows added in the app\ndf = pd.concat([df, pd.DataFrame(${JSON.stringify(records)})], ignore_index=True)\nMISSING = {`);
  }
  if (applied.length) {
    const PY = { Year: "v[:4]", Month: "v[:7]", Quarter: 'v[:4] + "-Q" + str((int(v[5:7]) + 2) // 3)', Weekday: 'date.fromisoformat(v).strftime("%A")' };
    const lines = applied.map((f) => f.part ? `df[${JSON.stringify(f.name)}] = apply(df[${JSON.stringify(f.source)}], lambda v: ${PY[f.part]} if isinstance(v, str) else None)` : `df[${JSON.stringify(f.name)}] = (${toPython(f.tree)}) + 0 * df.index.to_series()\ndf[${JSON.stringify(f.name)}] = df[${JSON.stringify(f.name)}].replace([np.inf, -np.inf], np.nan)`);
    script = script.replace('df.to_csv("cleaned_data.csv"', `# calculated columns\n${lines.join("\n")}\n\ndf.to_csv("cleaned_data.csv"`);
  }
  return script;
}

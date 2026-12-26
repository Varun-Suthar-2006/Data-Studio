# Raw Data Workbench

A React app that takes raw data through cleaning, analysis and a 16:9 dashboard you can submit to your team. Files you load on the app pages are processed in your browser. An optional local server adds login, database connections, scheduled refresh, email reports and sharing.

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Quick tour](#quick-tour)
- [Automation server](#automation-server)
- [How the data is processed](#how-the-data-is-processed)
- [Project structure](#project-structure)
- [Troubleshooting](#troubleshooting)
- [Limitations](#limitations)
- [Future work](#future-work)

## Features

| Area | What it does |
|---|---|
| Input | CSV, TSV, Excel (first sheet) and JSON (array of records) |
| Join | Adds columns from a second file using a matching column |
| Cleaning | Duplicates, spelling of categories, missing values, outliers |
| Quality | Score out of 100 before and after cleaning |
| Audit | Before and after view of changed and removed rows |
| Editing | Formula columns, extra rows, undo, redo, reset |
| Tables | Search, sort and pages of 25 rows |
| Analysis | Findings, summary statistics, correlations, method comparison |
| Pivot table | Rows, columns, value and calculation, with CSV download |
| Forecast | Straight-line monthly trend for 3, 6 or 12 months |
| Questions | Keyword-based answers about your data |
| Dashboard | Filters, drill-down, editable and draggable charts |
| Final dashboard | 16:9 canvas with alignment, themes, PDF, PNG and full screen |
| Export | PDF report, CSV, Excel, Python (pandas) script, project file |
| Display | Light and dark theme, works on narrow screens |
| Data checks | Rules and unusual months |
| Modelling | Date parts, ratio measures, appending files, Excel sheet choice |
| Dashboard extras | Several pages, click to filter, KPI targets, layout templates, table on the canvas |
| Connectors | PostgreSQL, MySQL, REST API, web file or published Google Sheet, inbox folder |
| Automation | Schedules, run history, email reports and failure alerts |
| Team | Login, admin/editor/viewer roles, row-level access, share links, comments, audit log, backup |
| AI (optional) | Answers from a data summary, using your own Gemini (or Claude) API key |

## Tech stack

| Purpose | Library |
|---|---|
| Interface | React 19 |
| Build tool | Vite 8 |
| Charts | Chart.js 4 |
| CSV | PapaParse |
| Excel | SheetJS (`xlsx`) |
| PDF | jsPDF |
| Icons | lucide-react |
| Server | Express 5, SQLite (built into Node), node-cron, Nodemailer |
| Database drivers | pg, mysql2 |

## Getting started

### Requirements

- Node.js 22.13 or later. The current LTS release is a good choice.
- A modern browser such as Chrome or Edge.
- Internet for installing packages. Fonts also load from Google Fonts.

### Run locally

```bash
cd data-workbench-react
npm install
npm run dev
```

This starts the app and the server together. Open `http://localhost:5173`. Press `Ctrl + C` to stop.

### Other commands

```bash
npm start      # build, then serve app and API on http://127.0.0.1:8787
npm test       # automated tests
npm run web    # app only, without the server
npm run build  # creates dist/, which can go on a static host without server features
```

## Quick tour

The app starts with made-up sales data so you can try every page.

1. **Load**: choose or drop your file.
2. **Join files** (optional): pick a second file and the matching columns. Joining resets settings, so do it first.
3. **Clean**: review the column types and choose a method for each.
4. **Before and after**: check what changed.
5. **Customise**: add formula columns or rows.
6. **Analyse, Pivot table, Forecast, Ask your data**: explore the results.
7. **Dashboard**: filter, create and arrange charts.
8. **Final dashboard**: lay out the 16:9 page and download it.
9. **Export**: save the cleaned data, report, script and project.

### Formulas

Put column names in square brackets. Only number columns can be used, with `+ - * /` and brackets.

```text
[Sales] * 0.2
[Sales] - [Units] * 150
[Profit] / [Sales]
```

These are examples. Use figures that are true for your business. A blank value or division by zero gives a blank result.

### Ask your data

It matches column names, category values and words such as *total*, *average*, *highest*, *lowest*, *how many* and *by*.

```text
Which City has the highest Sales?
Average Sales by Category
Total Sales in Pune
Sales by month
```

### Final dashboard

| Action | How |
|---|---|
| Automatic layout | **Auto arrange** |
| Move | Drag an item, or use the arrow keys (Shift moves 8 units) |
| Resize | Drag the round handle |
| Select several | Shift-click |
| Delete | **Delete** button or Delete key |
| Align | With one item, aligns to the slide; with several, to the selection |

Create or edit charts on the **Dashboard** page first. Dashboard filters also apply to the final dashboard. After moving items, **Auto arrange** replaces your layout; **Undo** restores it.

### Projects

**Save project** stores cleaning settings, formulas, added rows, filters, charts and the final layout as JSON. It does not store the data file. To reuse it, load a file with the same column names, then use **Open project**.

Refreshing the page clears your work, so save the project first. The project file contains any rows you typed in.

## Automation server

### First use

1. Open **Automation and sharing**.
2. Create the admin account. The first account is the admin.
3. Set up your data on the other pages (cleaning, formulas, rules, targets, charts).
4. Create a pipeline, choose a source and schedule, and keep **Use my current cleaning steps** ticked.
5. Press **Run now** to test it.

Scheduled runs happen only while the server is running. Times use `Asia/Kolkata` unless `TZ_NAME` is set.

### Sources

| Source | What to enter |
|---|---|
| PostgreSQL or MySQL | Connection address and one `SELECT` query. Use a database user with read-only rights. |
| REST API | Address, optional dotted path to the list, optional bearer token |
| Web file / Google Sheet | A direct CSV, JSON or Excel link. For Google Sheets use **Publish to web** as CSV, which makes that data public to anyone with the link. |
| Inbox folder | Put the file in `server-data/inbox/` |

Limits: 200,000 rows, and 25 MB for files and web responses.

### Email and AI

Copy `.env.example` to `.env`, fill in `SMTP_URL` for email or `GEMINI_API_KEY` for AI, then restart.

For Gemini, create a key at [Google AI Studio](https://aistudio.google.com/apikey), add it to `.env`, sign in on **Automation and sharing**, then use **Ask AI** on **Ask your data**. The AI receives column names, figures, findings and common category values, not full rows. On Gemini's free tier Google may use what you send to improve its products, so do not use it with confidential data. `ANTHROPIC_API_KEY` also works if no Gemini key is set.

### Roles and sharing

| Role | Can do |
|---|---|
| viewer | Open published dashboards and comment. Can be limited to rows matching one column value. |
| editor | Also create, run, share and delete pipelines |
| admin | Also manage users, read the audit log and download a backup |

A share link shows all rows to anyone who has it until it expires or you revoke it. It only works for people who can reach your server.

### Security

- The server listens on `127.0.0.1` only. Before opening it to a network, put it behind HTTPS and set a strong `APP_SECRET`.
- Editors can make the server request any web address or database it can reach, so give that role only to people you trust.
- Connection details are encrypted using `server-data/secret.key`. A database backup needs that key (or your `APP_SECRET`) to open them.
- Never commit `.env` or `server-data/`. Both are in `.gitignore`.

## How the data is processed

### Column types

| Type | Rule |
|---|---|
| id | Name suggests an identifier (ID, code, pin, phone), or many values start with 0 |
| date | At least 80% of values read as dates |
| number | At least 80% of values read as numbers. `₹`, `Rs`, `$`, commas and `%` are removed |
| category | Few distinct values |
| text | Everything else |
| empty | No values |

`%` is removed without dividing by 100. Dates like `03-04-2026` are read as day first, unless other values show the month comes first.

These values count as missing: blank, `NA`, `N/A`, `null`, `none`, `nan`, `-`, `?`, `missing`, `#N/A`.

### Cleaning order

1. Remove unticked and empty columns.
2. Trim spaces, convert numbers and dates, and unify category spelling.
3. Remove blank rows, then duplicates.
4. Drop rows for columns set to **Drop row**.
5. Fill missing values: mean, median, most common, zero, "Unknown" or forward fill.
6. Cap or remove outliers.

Formula columns are calculated after cleaning.

### Outliers

| Method | Outlier if the value is |
|---|---|
| IQR | more than 1.5 × IQR below the first quartile or above the third |
| Z-score | more than 3 standard deviations from the mean |

Outliers are kept unless you choose otherwise. Check whether they are errors before removing them.

### Quality score

| Part | Weight | Measures |
|---|---|---|
| Completeness | 40% | Cells that are not missing |
| Validity | 20% | Number and date values that can be read |
| Uniqueness | 20% | Rows that are not duplicates |
| Consistency | 20% | Category values with one spelling |

A high score does not prove the data is correct. Filled values are estimates.

### Python script

The exported script repeats the cleaning, added rows and formulas in pandas. It does not apply dashboard filters or charts.

```bash
pip install pandas numpy openpyxl
python clean_data.py
```

Put the input file in the same folder. It writes `cleaned_data.csv`. For joined data, also download **Joined input for the script**.

## Project structure

```text
data-workbench-react/
├── index.html
├── package.json
├── .env.example          email and AI settings
├── server/               API, connectors, scheduling, email, security
├── test/                 automated tests
├── vite.config.js
└── src/
    ├── main.jsx          entry point
    ├── App.jsx           state, navigation, undo and redo
    ├── styles.css        layout and themes
    ├── engine.js         type detection, cleaning, statistics, pandas script
    ├── dataset.js        columns and default settings
    ├── readFile.js       CSV, Excel and JSON reading
    ├── formula.js        formula parser (no eval)
    ├── chartData.js      grouping and sorting
    ├── format.js         number formatting (en-IN)
    ├── components/       one file per page, plus DataTable and ChartCard
    └── lib/
        ├── analysis.js   findings
        ├── checks.js     data rules, targets, unusual months
        ├── kpis.js       key figures and measures
        ├── ask.js        keyword questions
        ├── charts.js     chart setup and suggestions
        ├── design.js     16:9 layout, drawing and alignment
        ├── files.js      downloads
        ├── filters.js    dashboard filters
        ├── forecast.js   monthly trend
        ├── join.js       file join
        ├── project.js    save and open project
        ├── quality.js    quality score
        └── report.js     PDF report
```

## Troubleshooting

| Problem | Fix |
|---|---|
| `npm is not recognized` | Install Node.js, then reopen the terminal |
| `running scripts is disabled` (PowerShell) | Use `npm.cmd install` and `npm.cmd run dev` |
| `Could not read package.json` | Change into the `data-workbench-react` folder |
| File will not load | It needs a header row and at least one data row |
| Wrong column type | Fix the values in the source file and load it again |
| Chart missing on the final dashboard | Create it on **Dashboard**, then use **Add chart** |

## Limitations

- **Ask your data** answers by keywords. The **Ask AI** button needs the server and an API key.
- **Forecast** ignores seasons and one-off events and needs at least 4 months.
- **Join** uses only the first match for a repeated key.
- **PDF report** cannot print Devanagari text, and shows `₹` as `Rs`. The final dashboard export does not use that PDF font.
- All processing happens in the browser, so very large files may be slow.
- Automated tests cover cleaning and the server, not the screens.
- No maps, and no relationships between several tables beyond joining and appending.
- Built for a small team on one computer or server, not very large data.
- MySQL support has not been tested against a live database.
- **Security:** `xlsx` 0.18.5 from npm has known advisories for crafted files. Open only Excel files you trust, or move to a newer SheetJS release before publishing the app. The server also reads Excel from web links, so only connect sources you trust.

## Future work

- Maps and more chart types
- Data models with relationships between tables
- Google sign-in for private Google Sheets
- Screen tests
- Cloud deployment with a hosted database

import { useEffect, useState } from "react";
import { api } from "../api.js";
import SnapshotView from "./SnapshotView.jsx";

export default function SharedView({ token }) {
  const [state, setState] = useState({});
  useEffect(() => { api("/shared/" + encodeURIComponent(token)).then((snapshot) => setState({ snapshot }), (e) => setState({ error: e.message })); }, [token]);
  return (
    <div className="content">
      <h1>{state.snapshot?.name ?? "Shared dashboard"}</h1>
      {state.error && <p className="warn">{state.error}</p>}
      {state.snapshot ? <SnapshotView snapshot={state.snapshot} /> : !state.error && <p>Loading…</p>}
    </div>
  );
}

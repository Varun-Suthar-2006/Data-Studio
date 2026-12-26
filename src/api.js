import { useEffect, useState } from "react";
import { ADDITIVE_NOT } from "./engine.js";
import { kpisFor } from "./lib/kpis.js";
import { findingsFor } from "./lib/analysis.js";
import { anomalies } from "./lib/checks.js";

const store = {
  get: () => { try { return JSON.parse(sessionStorage.getItem("session")); } catch { return null; } },
  set: (v) => { try { v ? sessionStorage.setItem("session", JSON.stringify(v)) : sessionStorage.removeItem("session"); } catch { /* storage blocked */ } },
};
export const saveSession = store.set;

export async function api(path, body, method) {
  const token = store.get()?.token;
  let res;
  try {
    res = await fetch("/api" + path, {
      method: method || (body ? "POST" : "GET"),
      headers: { ...(body && { "content-type": "application/json" }), ...(token && { authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error("The server is not reachable.");
  }
  const json = await res.json().catch(() => null);
  if (res.status === 401 && token) store.set(null);
  if (!res.ok || json === null) throw new Error(json?.error || "The server is not running. Start it with: npm run server");
  return json;
}

/* status is null while checking, false when there is no server */
export function useServer() {
  const [status, setStatus] = useState(null);
  const [user, setUser] = useState(store.get()?.user ?? null);
  useEffect(() => { api("/status").then(setStatus, () => setStatus(false)); }, []);
  const signIn = (session) => { store.set(session); setUser(session?.user ?? null); };
  return { status, user, signIn, setStatus };
}

export const aiSummary = (data) => ({
  rows: data.rows.length,
  columns: data.cols.map((c) => `${c.name} (${c.type})`),
  figures: kpisFor(data, ADDITIVE_NOT),
  findings: findingsFor(data),
  unusual: anomalies(data),
});

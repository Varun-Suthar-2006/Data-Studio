import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server/app.js";

test("login, roles, pipeline run, row-level access, links and failures", async () => {
  const dir = mkdtempSync(join(tmpdir(), "wb-"));
  const server = createApp({ dataDir: dir });
  const listener = server.app.listen(0, "127.0.0.1");
  await new Promise((r) => listener.once("listening", r));
  const base = `http://127.0.0.1:${listener.address().port}/api`;
  const call = async (path, token, body, method) => {
    const res = await fetch(base + path, { method: method || (body ? "POST" : "GET"), headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  try {
    const admin = (await call("/setup", null, { email: "a@x.in", password: "password1" })).body.token;
    assert.equal((await call("/setup", null, { email: "b@x.in", password: "password1" })).status, 403);
    assert.equal((await call("/pipelines")).status, 401);
    assert.equal((await call("/users", admin, { email: "v@x.in", password: "password1", role: "viewer", rowColumn: "City", rowValue: "pune" })).status, 200);
    const viewer = (await call("/login", null, { email: "v@x.in", password: "password1" })).body.token;

    writeFileSync(join(dir, "inbox", "s.csv"), "City,Sales\nPune,10\nThane,20\nPune,30\n");
    const source = { type: "folder", file: "s.csv" };
    assert.equal((await call("/pipelines", viewer, { name: "p", source })).status, 403);
    assert.equal((await call("/pipelines", admin, { name: "p", source, schedule: "bad" })).status, 400);
    const { id } = (await call("/pipelines", admin, { name: "Sales", source, schedule: "0 9 * * *" })).body;
    assert.equal((await call(`/pipelines/${id}/run`, admin, {})).body.ok, true);
    assert.equal((await call(`/pipelines/${id}/snapshot`, admin)).body.rows.length, 3);
    assert.equal((await call(`/pipelines/${id}/snapshot`, viewer)).status, 404); /* not published */

    const open = (await call("/pipelines", admin, { name: "Open", source, published: true })).body.id;
    await call(`/pipelines/${open}/run`, admin, {});
    const mine = (await call(`/pipelines/${open}/snapshot`, viewer)).body;
    assert.equal(mine.rows.length, 2);
    assert.ok(!JSON.stringify(mine).includes("Thane"));
    assert.equal((await call(`/pipelines/${open}/comments`, viewer, { text: "Looks good" })).status, 200);

    const { token } = (await call(`/pipelines/${id}/share`, admin, { days: 1 })).body;
    assert.equal((await call(`/shared/${token}`)).body.rows.length, 3);
    assert.equal((await call("/shared/wrong")).status, 404);

    const escape = (await call("/pipelines", admin, { name: "bad", source: { type: "folder", file: "../secret.key" } })).body.id;
    assert.equal((await call(`/pipelines/${escape}/run`, admin, {})).body.ok, false);
    assert.ok(!readFileSync(join(dir, "workbench.db")).includes('"type":"folder","file":"s.csv"'));
  } finally {
    listener.close();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

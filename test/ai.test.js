import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { askAi } from "../server/ai.js";

test("Gemini request and reply", async () => {
  let seen;
  const fake = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      seen = { key: req.headers["x-goog-api-key"], body: JSON.parse(body) };
      res.end(JSON.stringify({ steps: [{ type: "thought" }, { type: "model_output", content: [{ type: "text", text: "Pune leads." }] }] }));
    });
  });
  await new Promise((r) => fake.listen(0, "127.0.0.1", r));
  process.env.GEMINI_API_KEY = "test-key";
  process.env.GEMINI_URL = `http://127.0.0.1:${fake.address().port}`;
  try {
    assert.equal(await askAi("Which city?", { rows: 3 }), "Pune leads.");
    assert.equal(seen.key, "test-key");
    assert.equal(seen.body.store, false);
    assert.match(seen.body.input, /Which city\?/);
  } finally {
    fake.close();
  }
});

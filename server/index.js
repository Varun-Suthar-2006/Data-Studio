import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || "127.0.0.1"; /* reachable from this computer only, unless changed */
const { app } = createApp({ dataDir: process.env.DATA_DIR || path("../server-data"), distDir: path("../dist") });

app.listen(port, host, () => console.log(`Server ready on http://${host}:${port}`));

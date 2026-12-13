import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
const require = createRequire(import.meta.url);
if (existsSync(".env")) process.loadEnvFile(".env");
const dev = process.argv[2] === "dev";
function run(file, args, env = {}) {
  return spawn(process.execPath, [file, ...args], {
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
}
if (dev) {
  const compiler = run(require.resolve("typescript/bin/tsc"), [
    "-p",
    "apps/api/tsconfig.json",
  ]);
  const code = await new Promise((resolve) => compiler.on("exit", resolve));
  if (code !== 0) process.exit(code || 1);
}
const watcher = dev
  ? run(require.resolve("typescript/bin/tsc"), [
      "-p",
      "apps/api/tsconfig.json",
      "--watch",
      "--preserveWatchOutput",
    ])
  : null;
const api = dev
  ? run("--watch", ["dist/apps/api/src/main.js"])
  : run("dist/apps/api/src/main.js", []);
const web = run(require.resolve("next/dist/bin/next"), [
  dev ? "dev" : "start",
  "apps/web",
  ...(dev ? ["--webpack"] : []),
  "-H",
  process.env.WEB_HOST || "127.0.0.1",
  "-p",
  process.env.PORT || "3000",
]);
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  watcher?.kill();
  api.kill();
  web.kill();
  process.exit(code);
}
api.on("exit", (code) => stop(code ?? 1));
web.on("exit", (code) => stop(code ?? 1));
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

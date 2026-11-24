import { spawnSync } from "node:child_process";
import path from "node:path";

/** Runs e2e/prepare-db.ts with tsx (see that file) before any test. */
export default function globalSetup() {
  const cli = require.resolve("tsx/cli");
  const result = spawnSync(process.execPath, [cli, path.join(__dirname, "prepare-db.ts")], {
    stdio: "inherit",
    env: process.env,
  });
  if (result.status !== 0) throw new Error("Preparing the end-to-end database failed.");
}

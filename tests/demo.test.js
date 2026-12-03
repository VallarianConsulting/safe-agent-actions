import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

test("the demo runs and shows the refusals, not just the happy path", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const out = execFileSync(process.execPath, ["examples/demo.mjs"], { cwd: root, encoding: "utf-8", timeout: 60000 });
  assert.match(out, /already claimed/);
  assert.match(out, /no longer looks as this job left it/);
  assert.match(out, /key belongs to job-7, not job-8/);
  assert.match(out, /Bearer \[redacted\]/);
  // the audit must contain both an ok and a refused line
  assert.match(out, /approval job-7 ok/);
  assert.match(out, /approval job-7 refused/);
});

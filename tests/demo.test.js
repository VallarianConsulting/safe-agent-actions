import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const out = execFileSync(process.execPath, ["examples/demo.mjs"], {
  cwd: path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
  encoding: "utf-8", timeout: 60000,
});

test("the demo tells a story a stranger can follow", () => {
  assert.match(out, /A job, from start to finish/);
  assert.match(out, /legal moves/);              // not one fake single journey
  assert.match(out, /someone else changed it in between/);   // explains the second attempt
  assert.match(out, /only a job that is done can be undone/);
  assert.match(out, /delete/);
  assert.equal(out.split("what a reader sees").length - 1, 1);
});

test("every line the demo prints is explained and no field is printed as null", () => {
  assert.ok(!out.includes("null"), "the demo must not print an unexplained null");
  for (const line of out.split("\n").filter((l) => /^\d+\.\s/.test(l))) assert.ok(line.length > 20, line);
});

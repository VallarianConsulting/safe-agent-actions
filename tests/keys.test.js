import test from "node:test";
import assert from "node:assert/strict";
import { InMemoryStore } from "../src/store.js";
import { issueKey, useKey, sweepExpired } from "../src/keys.js";

function setup() {
  const s = new InMemoryStore();
  s.putJob({ id: "job-1", state: "fixing", version: 1 });
  return s;
}

test("a key is scoped to the job that issued it", () => {
  const s = setup();
  const k = issueKey(s, "job-1", { scope: "write", ttlMinutes: 30, at: 0 });
  assert.equal(useKey(s, k.id, { jobId: "job-1", scope: "write", at: 10 }).ok, true);
  const r = useKey(s, k.id, { jobId: "job-2", scope: "write", at: 10 });
  assert.equal(r.ok, false);
  assert.match(r.reason, /job/);
});

test("a read-only key cannot write", () => {
  const s = setup();
  const k = issueKey(s, "job-1", { scope: "read", ttlMinutes: 30, at: 0 });
  const r = useKey(s, k.id, { jobId: "job-1", scope: "write", at: 10 });
  assert.equal(r.ok, false);
  assert.match(r.reason, /scope/);
});

test("an expired key is refused; just before expiry it works", () => {
  const s = setup();
  const k = issueKey(s, "job-1", { scope: "write", ttlMinutes: 30, at: 0 });
  assert.equal(useKey(s, k.id, { jobId: "job-1", scope: "write", at: 29 * 60 }).ok, true);
  const r = useKey(s, k.id, { jobId: "job-1", scope: "write", at: 31 * 60 });
  assert.equal(r.ok, false);
  assert.match(r.reason, /expired/);
});

test("the sweeper expires exactly the expired ones", () => {
  const s = setup();
  const old = issueKey(s, "job-1", { scope: "write", ttlMinutes: 30, at: 0 });
  const fresh = issueKey(s, "job-1", { scope: "read", ttlMinutes: 30, at: 20 * 60 });
  const n = sweepExpired(s, { at: 31 * 60 });
  assert.equal(n, 1);
  assert.equal(s.getKey(old.id).expired, true);
  assert.equal(s.getKey(fresh.id).expired, false);
});

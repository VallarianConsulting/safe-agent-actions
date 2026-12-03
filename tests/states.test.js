import test from "node:test";
import assert from "node:assert/strict";
import { InMemoryStore } from "../src/store.js";
import { transition, LEGAL, STATES } from "../src/states.js";

function job(store) {
  store.putJob({ id: "job-1", state: "intake", version: 1 });
  return store;
}

test("the legal path is walkable", () => {
  const s = job(new InMemoryStore());
  assert.equal(transition(s, "job-1", "triage", { at: 0 }).job.state, "triage");
  assert.equal(transition(s, "job-1", "reported", { at: 1 }).job.state, "reported");
});

test("an illegal move is refused and nothing is written", () => {
  const s = job(new InMemoryStore());
  transition(s, "job-1", "triage", { at: 0 });
  const r = transition(s, "job-1", "fixing", { at: 1 });
  assert.equal(r.ok, false);
  assert.match(r.reason, /not legal/);
  assert.equal(s.getJob("job-1").state, "triage");
});

test("terminal states have no exits", () => {
  for (const s of ["reported", "failed", "denied"]) assert.deepEqual(LEGAL[s], [], s);
  assert.ok(STATES.includes("undone"));
});

test("a write that states the state it expects is refused if that state changed underneath it", () => {
  const s = job(new InMemoryStore());
  transition(s, "job-1", "triage", { at: 0 });
  transition(s, "job-1", "reported", { at: 1 });
  // The row is now at reported. A caller that still believes it is at intake cannot write.
  const stale = transition(s, "job-1", "triage", { at: 1, expect: "intake" });
  assert.equal(stale.ok, false);
  assert.equal(stale.reason, "state-changed");
  assert.equal(s.getJob("job-1").state, "reported");
});

test("control: without the guard the stale write lands, so the guard is what stops it", () => {
  const s = job(new InMemoryStore({ guard: false }));
  transition(s, "job-1", "triage", { at: 0 });
  const r = transition(s, "job-1", "triage", { at: 1, expect: "intake" });
  assert.equal(r.ok, true);
  assert.equal(r.job.state, "triage");   // it clobbered a state it never saw
  assert.equal(s.getJob("job-1").state, "triage");
});

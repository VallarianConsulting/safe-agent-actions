import test from "node:test";
import assert from "node:assert/strict";
import { InMemoryStore } from "../src/store.js";
import { claimApproval, writeForJob } from "../src/approval.js";

function setup(storeOpts = {}) {
  const s = new InMemoryStore(storeOpts);
  s.putJob({ id: "job-1", state: "quoted", version: 1 });
  return s;
}

test("nothing is written for a job that has no approval", () => {
  const s = setup();
  const r = writeForJob(s, "job-1", { at: 2 });
  assert.equal(r.ok, false);
  assert.match(r.reason, /no approval/);
});

test("two concurrent approvals of the same job: only one wins", () => {
  const s = setup();
  // Both read the same state, then both try to claim it.
  const a = s.prepareClaim("job-1", { field: "approved_by", expect: null });
  const b = s.prepareClaim("job-1", { field: "approved_by", expect: null });
  const ra = claimApproval(s, a, "alice", 3);
  const rb = claimApproval(s, b, "bob", 4);
  assert.equal(ra.ok, true);
  assert.equal(rb.ok, false);
  assert.equal(rb.lostTo, "alice");
  assert.equal(s.getJob("job-1").approved_by, "alice");
});

test("control: without the guard both approvals land, so the guard is what decides", () => {
  const s = setup({ guard: false });
  const a = s.prepareClaim("job-1", { field: "approved_by", expect: null });
  const b = s.prepareClaim("job-1", { field: "approved_by", expect: null });
  assert.equal(claimApproval(s, a, "alice", 3).ok, true);
  assert.equal(claimApproval(s, b, "bob", 4).ok, true);
  assert.equal(s.getJob("job-1").approved_by, "bob");
});

test("an approval counts only for the job it names", () => {
  const s = setup();
  const other = new InMemoryStore();
  other.putJob({ id: "job-2", state: "quoted", approved_by: "alice", version: 1 });
  assert.equal(claimApproval(s, s.prepareClaim("job-1", { field: "approved_by", expect: null }), "bob", 3).ok, true);
  const r = writeForJob(s, "job-1", { at: 4 });
  assert.equal(r.ok, true);
  assert.equal(writeForJob(other, "job-1", { at: 4 }).ok, false); // job-1 is not on that store
});

test("a re-fix after an undo needs a new approval; the old one does not carry", () => {
  const s = setup();
  claimApproval(s, s.prepareClaim("job-1", { field: "approved_by", expect: null }), "alice", 3);
  s.putJob({ id: "job-1", state: "undone", approved_by: null, version: 2 });
  assert.equal(writeForJob(s, "job-1", { at: 5 }).ok, false);
  assert.match(writeForJob(s, "job-1", { at: 5 }).reason, /new approval/);
});

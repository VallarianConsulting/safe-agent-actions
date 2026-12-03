import test from "node:test";
import assert from "node:assert/strict";
import { InMemoryStore } from "../src/store.js";
import { AuditLog } from "../src/audit.js";
import { claimApproval, writeForJob } from "../src/approval.js";

function setup() {
  const s = new InMemoryStore();
  s.putJob({ id: "job-1", state: "quoted", version: 1 });
  return s;
}

test("every action writes a line naming who, when and which job", () => {
  const s = setup();
  const log = new AuditLog();
  claimApproval(s, s.prepareClaim("job-1", { field: "approved_by", expect: null }), "alice", 7, log);
  const r = writeForJob(s, "job-1", { at: 8 }, log);
  assert.equal(r.ok, true);
  const lines = log.lines();
  assert.equal(lines.length, 2);
  for (const l of lines) {
    assert.equal(l.job, "job-1");
    assert.ok(l.actor && l.at && l.action);
  }
  assert.equal(lines[1].action, "write");
});

test("a refusal is written too - the record must show what did not happen", () => {
  const s = setup();
  const log = new AuditLog();
  const r = writeForJob(s, "job-1", { at: 8 }, log);
  assert.equal(r.ok, false);
  assert.equal(log.lines().length, 1);
  assert.equal(log.lines()[0].outcome, "refused");
  assert.match(log.lines()[0].reason, /no approval/);
});

test("the audit line for a lost race names the winner", () => {
  const s = setup();
  const log = new AuditLog();
  const a = s.prepareClaim("job-1", { field: "approved_by", expect: null });
  const b = s.prepareClaim("job-1", { field: "approved_by", expect: null });
  claimApproval(s, a, "alice", 7, log);
  claimApproval(s, b, "bob", 8, log);
  const loser = log.lines().find((l) => l.outcome === "refused");
  assert.equal(loser.actor, "bob");
  assert.equal(loser.lost_to, "alice");
});

test("an audit line keeps the shape cut, not the value", () => {
  const log = new AuditLog();
  log.record({ action: "write", job: "job-1", actor: "alice", at: 9, outcome: "ok",
              detail: { header: "Authorization: Bearer sk-abcdefghijklmnopqrstuvwxyz1234" } });
  assert.match(log.lines()[0].detail.header, /Bearer \[redacted\]/);
});

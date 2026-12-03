import test from "node:test";
import assert from "node:assert/strict";
import { InMemoryStore } from "../src/store.js";
import { undo } from "../src/undo.js";

function setup() {
  const s = new InMemoryStore();
  s.putJob({ id: "job-1", state: "done", version: 1 });
  s.putObject({ id: "obj-1", price: 8, title: "Widget" });   // the job applied its change
  s.recordChange({ jobId: "job-1", kind: "update", objectId: "obj-1", before: { price: 10, title: "Widget" }, after: { price: 8, title: "Widget" } });
  return s;
}

test("undo takes back exactly what the job recorded", () => {
  const s = setup();
  const r = undo(s, "job-1", { at: 100, windowHours: 24 });
  assert.equal(r.ok, true);
  assert.deepEqual(s.getObject("obj-1"), { id: "obj-1", price: 10, title: "Widget" });
  assert.deepEqual(r.reverted, [{ kind: "update", objectId: "obj-1" }]);
});

test("undo refuses when the object no longer looks as the job left it", () => {
  const s = setup();
  s.putObject({ id: "obj-1", price: 12, title: "Widget" }); // someone else changed it
  const r = undo(s, "job-1", { at: 100, windowHours: 24 });
  assert.equal(r.ok, false);
  assert.match(r.refused[0].reason, /no longer/);
  assert.deepEqual(s.getObject("obj-1"), { id: "obj-1", price: 12, title: "Widget" }); // nothing was applied
});

test("undo applies nothing when one item would be refused", () => {
  const s = setup();
  s.putObject({ id: "obj-2", note: "b" });   // the job created it
  s.recordChange({ jobId: "job-1", kind: "create", objectId: "obj-2", before: null, after: { note: "b" } });
  s.putObject({ id: "obj-2", note: "changed" });
  const r = undo(s, "job-1", { at: 100, windowHours: 24 });
  assert.equal(r.ok, false);
  assert.equal(r.reverted.length, 0);
  assert.deepEqual(s.getObject("obj-2"), { id: "obj-2", note: "changed" });
  // nothing was applied at all, so the price this job changed stays as it is now
  assert.deepEqual(s.getObject("obj-1"), { id: "obj-1", price: 8, title: "Widget" });
});

test("undo is refused outside the window; inside it is allowed", () => {
  const s = setup();
  const late = undo(s, "job-1", { at: 90000, windowHours: 24, jobDoneAt: 0 });  // 25 hours after the job finished
  assert.equal(late.ok, false);
  assert.match(late.reason, /window/);
  const early = undo(s, "job-1", { at: 100, windowHours: 24, jobDoneAt: 0 });
  assert.equal(early.ok, true);
});

test("a change the job did not record is never touched", () => {
  const s = setup();
  s.putObject({ id: "obj-9", price: 6 });   // job-2 applied its own change here
  s.recordChange({ jobId: "job-2", kind: "update", objectId: "obj-9", before: { price: 5 }, after: { price: 6 } });
  const r = undo(s, "job-1", { at: 100, windowHours: 24 });
  assert.equal(r.ok, true);
  assert.deepEqual(s.getObject("obj-9"), { id: "obj-9", price: 6 });
});

test("only a job that is finished can be undone", () => {
  const s = new InMemoryStore();
  s.putJob({ id: "job-1", state: "fixing", version: 1 });
  s.putObject({ id: "obj-1", price: 8, title: "Widget" });   // mid-write, not finished
  s.recordChange({ jobId: "job-1", kind: "update", objectId: "obj-1", before: { price: 10 }, after: { price: 8 } });
  const r = undo(s, "job-1", { at: 100, windowHours: 24 });
  assert.equal(r.ok, false);
  assert.match(r.reason, /only a job that is done can be undone/);
  assert.deepEqual(s.getObject("obj-1"), { id: "obj-1", price: 8, title: "Widget" }); // nothing applied
});

test("control: a job that is done can be undone", () => {
  const s = setup();   // fixture job is done
  assert.equal(undo(s, "job-1", { at: 100, windowHours: 24 }).ok, true);
});

test("a delete the job made is put back", () => {
  const s = new InMemoryStore();
  s.putJob({ id: "job-1", state: "done", version: 1 });
  s.recordChange({ jobId: "job-1", kind: "delete", objectId: "note-4", before: { note: "was here" }, after: null });
  // the row is gone now, exactly as the job left it
  const r = undo(s, "job-1", { at: 100, windowHours: 24 });
  assert.equal(r.ok, true);
  assert.deepEqual(s.getObject("note-4"), { id: "note-4", note: "was here" });
  assert.deepEqual(r.reverted, [{ kind: "delete", objectId: "note-4" }]);
});

test("a delete is refused if that id was reused by someone else", () => {
  const s = new InMemoryStore();
  s.putJob({ id: "job-1", state: "done", version: 1 });
  s.recordChange({ jobId: "job-1", kind: "delete", objectId: "note-4", before: { note: "was here" }, after: null });
  s.putObject({ id: "note-4", note: "someone else wrote this" });
  const r = undo(s, "job-1", { at: 100, windowHours: 24 });
  assert.equal(r.ok, false);
  assert.match(r.refused[0].reason, /no longer/);
  assert.equal(s.getObject("note-4").note, "someone else wrote this");
});

// A job, from start to finish. Nothing here is real data.
import { InMemoryStore, LEGAL, transition, claimApproval, writeForJob, undo, redact, issueKey, useKey, sweepExpired, AuditLog } from "../src/index.js";

const store = new InMemoryStore();
const log = new AuditLog();
store.putJob({ id: "job-7", state: "intake", version: 1 });
store.putObject({ id: "page-3", price: 12, title: "Sample page" });

console.log("A job, from start to finish. Nothing here is real data.\n");

console.log("1. The legal moves, read as a table rather than one journey:");
for (const [from, to] of Object.entries(LEGAL)) console.log(`   ${from} -> ${to.length ? to.join(", ") : "no exit (terminal)"}`);

console.log("\n2. Intake, triage, quote.");
transition(store, "job-7", "triage", { at: 10 }, log);
transition(store, "job-7", "quoted", { at: 11 }, log);

console.log("\n3. Two people approve the same job at the same moment. The claim is read-then-write, so only one wins.");
const a = store.prepareClaim("job-7", { field: "approved_by", expect: null });
const b = store.prepareClaim("job-7", { field: "approved_by", expect: null });
console.log(`   alice wins: ${claimApproval(store, a, "alice", 20, log).ok}`);
const bob = claimApproval(store, b, "bob", 21, log);
console.log(`   bob is refused and told who won: ${bob.reason} (lost to ${bob.lostTo})`);

transition(store, "job-7", "awaiting_approval", { at: 22 }, log);   // the approved quote moves the job

console.log("\n4. A key for this job only. It works for job-7, and is refused for another job.");
const key = issueKey(store, "job-7", { scope: "write", ttlMinutes: 30, at: 23 }, log);
console.log(`   same job, write scope: ${useKey(store, key.id, { jobId: "job-7", scope: "write", at: 23 }, log).ok}`);
console.log(`   another job: ${useKey(store, key.id, { jobId: "job-8", scope: "write", at: 24 }, log).reason}`);
console.log(`   read-only key asked to write: ${useKey(store, key.id, { jobId: "job-7", scope: "read", at: 25 }, log).reason}`);

console.log("\n5. The job writes, and records exactly what it changed.");
store.recordChange({ jobId: "job-7", kind: "update", objectId: "page-3", before: { price: 12, title: "Sample page" }, after: { price: 9, title: "Sample page" } });
store.putObject({ id: "page-3", price: 9, title: "Sample page" });
transition(store, "job-7", "fixing", { at: 26 }, log);
transition(store, "job-7", "verifying", { at: 27 }, log);
transition(store, "job-7", "done", { at: 28 }, log);

console.log("\n6. A job that is still working cannot be undone. Half a job taken back is not an undo.");
store.recordChange({ jobId: "job-7", kind: "delete", objectId: "note-4", before: { note: "the old note" }, after: null });
store.deleteObject("note-4");
store.putJob({ id: "job-9", state: "fixing", version: 1 });
store.recordChange({ jobId: "job-9", kind: "update", objectId: "page-3", before: { price: 9 }, after: { price: 4 } });
console.log(`   job-9 is mid-write: ${undo(store, "job-9", { at: 40, windowHours: 24 }).reason}`);

console.log("\n7. Job-7 is finished, so it can be undone - but the page is not as the job left it.");
store.putObject({ id: "page-3", price: 11, title: "Sample page" });   // someone else changed it in between
console.log("   someone else changed it in between, so nothing is applied:");
console.log(`   ${undo(store, "job-7", { at: 41, windowHours: 24 }).refused[0].reason}`);

console.log("\n8. Put the page back exactly as job-7 left it, and the same undo now applies.");
store.putObject({ id: "page-3", price: 9, title: "Sample page" });
const r = undo(store, "job-7", { at: 42, windowHours: 24, jobDoneAt: 28 });
console.log(`   applied: ${r.reverted.map((x) => `${x.kind} ${x.objectId}`).join(", ")}`);
console.log(`   page-3 is back to price ${store.getObject("page-3").price}, and note-4 is put back because the job deleted it`);

console.log("\n9. An expired key is refused, and the sweeper takes exactly the expired one.");
console.log(`   at 31 minutes: ${useKey(store, key.id, { jobId: "job-7", scope: "write", at: 22 + 31 * 60 }, log).reason}`);
console.log(`   swept: ${sweepExpired(store, { at: 22 + 31 * 60 }, log)}`);

console.log("\n10. what a reader sees: the credential is cut, the rest of the line is kept.");
console.log("   " + JSON.stringify(redact({ job: "job-7", settings: { header: "Authorization: Bearer sk-abcdefghijklmnopqrstuvwxyz1234", label: "shop" } })));

console.log("\n11. The trail, including what did not happen:");
for (const l of log.lines()) {
  const who = l.actor ?? "system";
  const note = [l.reason, l.lost_to ? `lost to ${l.lost_to}` : ""].filter(Boolean).join(", ");
  console.log(`   t=${l.at} ${who} ${l.action} job=${l.job} ${l.outcome}${note ? ` (${note})` : ""}`);
}

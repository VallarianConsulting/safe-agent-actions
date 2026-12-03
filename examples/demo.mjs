// One job, end to end, printed as it happens. Nothing here is real data.
import { InMemoryStore, STATES, transition, claimApproval, writeForJob, undo, redact, issueKey, useKey, sweepExpired, AuditLog } from "../src/index.js";

const show = (label, r) => console.log(label, JSON.stringify(r));
const store = new InMemoryStore();
const log = new AuditLog();
store.putJob({ id: "job-7", state: "intake", version: 1 });
store.putObject({ id: "page-3", price: 12, title: "Sample page" });

console.log("path", STATES.join(" -> "));
transition(store, "job-7", "triage", { at: 1 }, log);
transition(store, "job-7", "quoted", { at: 2 }, log);

// Two people approve the same job at the same moment.
const a = store.prepareClaim("job-7", { field: "approved_by", expect: null });
const b = store.prepareClaim("job-7", { field: "approved_by", expect: null });
show("approval alice:", claimApproval(store, a, "alice", 3, log));
show("approval bob:", claimApproval(store, b, "bob", 4, log));
transition(store, "job-7", "fixing", { at: 5 }, log);

const key = issueKey(store, "job-7", { scope: "write", ttlMinutes: 30, at: 6 }, log);
show("key use, same job:", useKey(store, key.id, { jobId: "job-7", scope: "write", at: 7 }, log));
show("key use, other job:", useKey(store, key.id, { jobId: "job-8", scope: "write", at: 7 }, log));

// The job writes, and records exactly what it wrote.
store.putObject({ id: "page-3", price: 9, title: "Sample page" });
store.recordChange({ jobId: "job-7", kind: "update", objectId: "page-3", before: { price: 12, title: "Sample page" }, after: { price: 9, title: "Sample page" } });
transition(store, "job-7", "verifying", { at: 8 }, log);
transition(store, "job-7", "done", { at: 9 }, log);

// Someone else changed the same page while the job was finished: undo must refuse.
store.putObject({ id: "page-3", price: 11, title: "Sample page" });
show("undo:", undo(store, "job-7", { at: 100, windowHours: 24, jobDoneAt: 9 }));

// Put it back as the job left it, and undo works.
store.putObject({ id: "page-3", price: 9, title: "Sample page" });
show("undo, again:", undo(store, "job-7", { at: 100, windowHours: 24, jobDoneAt: 9 }));
show("expired keys swept:", sweepExpired(store, { at: 60 * 60 }, log));

console.log("\nwhat a reader sees:");
show("what a reader sees:", redact({ job: "job-7", settings: { header: "Authorization: Bearer sk-abcdefghijklmnopqrstuvwxyz1234", label: "shop" } }));
console.log("\naudit:");
for (const l of log.lines()) console.log(`${l.at} ${l.action} ${l.job} ${l.outcome}${l.reason ? " " + l.reason : ""}`);

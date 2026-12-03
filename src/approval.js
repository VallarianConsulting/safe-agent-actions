// A fix is written only after someone approved it, for that job. Two people approving the
// same job at the same time is the case that decides: only one claim wins, and the loser is
// told who won rather than being left thinking they approved it.
import { redactValue } from "./redactor.js";

export function claimApproval(store, token, actor, at, log) {
  if (!token) return { ok: false, reason: "job not found" };
  const r = store.claim(token, actor);
  if (log) log.record({ action: "approval", job: token.id, actor, at, outcome: r.ok ? "ok" : "refused", reason: r.reason, lost_to: r.lostTo });
  if (!r.ok) return { ok: false, reason: r.reason, lostTo: r.lostTo };
  store.getJob(token.id).approved_at = at;
  return { ok: true, job: r.job };
}

export function writeForJob(store, jobId, { at }, log) {
  const job = store.getJob(jobId);
  if (!job) return record(log, { action: "write", job: jobId, at, outcome: "refused", reason: "job not found" });
  if (job.state === "undone") return record(log, { action: "write", job: jobId, at, outcome: "refused", reason: "a re-fix needs a new approval; the old one does not carry" });
  if (!job.approved_by) return record(log, { action: "write", job: jobId, at, outcome: "refused", reason: "no approval for this job, so nothing was written" });
  const r = { ok: true, job };
  if (log) record(log, { action: "write", job: jobId, actor: job.approved_by, at, outcome: "ok", detail: redactValue({ approved_by: job.approved_by }) });
  return r;
}

function record(log, line) {
  if (log) log.record(line);
  return { ok: false, reason: line.reason };
}

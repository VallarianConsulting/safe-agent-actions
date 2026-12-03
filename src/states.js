// The one place a job's state changes. Legal moves only, and every write states the
// state it expects: a caller that was looking at an old row does not get to overwrite it.
export const STATES = ["intake", "triage", "reported", "failed", "quoted", "awaiting_approval",
  "fixing", "verifying", "done", "undone", "denied"];

// reported, failed and denied are terminal. undone -> awaiting_approval is the documented
// re-fix path: a new approval is needed before anything is written again.
export const LEGAL = {
  intake: ["triage"],
  triage: ["reported", "quoted", "failed"],
  quoted: ["awaiting_approval", "failed"],
  awaiting_approval: ["fixing", "denied", "failed"],
  fixing: ["verifying", "failed"],
  verifying: ["done", "failed"],
  done: ["undone", "failed"],
  undone: ["awaiting_approval"],
  reported: [], failed: [], denied: [],
};

export function transition(store, jobId, to, { at, expect } = {}) {
  const row = store.getJob(jobId);
  if (!row) return { ok: false, reason: "job not found" };
  const from = expect ?? row.state;
  // Preconditions, in the order that matters: first the state the caller says it saw,
  // then whether the move is legal from there. Nothing is written unless both hold.
  if (store.guard && row.state !== from) return { ok: false, reason: "state-changed", job: row };
  if (!LEGAL[from].includes(to)) return { ok: false, reason: `moving ${from} -> ${to} is not legal` };
  return store.compareAndSwapJob(jobId, from, { state: to, changed_at: at });
}

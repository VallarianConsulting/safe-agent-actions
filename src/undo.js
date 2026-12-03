// Undo takes back exactly what this job recorded, and only if each object still looks the
// way the job left it. If anyone else touched it in the meantime, undo refuses: silently
// overwriting someone's change is worse than not undoing. It is all-or-nothing, so a
// partial undo cannot leave half a job taken back.
export function undo(store, jobId, { at, windowHours = 24, jobDoneAt } = {}) {
  const job = store.getJob(jobId);
  if (!job) return { ok: false, reason: "job not found" };
  // A job that is still working has not finished what it is doing: taking back half of it
  // is not an undo. Only a finished job is undone.
  if (job.state !== "done") return { ok: false, reason: `only a job that is done can be undone (this one is ${job.state})` };
  if (jobDoneAt !== undefined && at - jobDoneAt > windowHours * 3600) {
    return { ok: false, reason: `outside the undo window (${windowHours}h): the job finished at ${jobDoneAt}, this is ${at}` };
  }
  const changes = store.changesFor(jobId);
  if (!changes.length) return { ok: false, reason: "nothing recorded for this job, so there is nothing to take back" };

  const refused = [];
  for (const c of changes) {
    const now = store.getObject(c.objectId);
    if (!same(now, c.after)) refused.push({ kind: c.kind, objectId: c.objectId, reason: `object ${c.objectId} no longer looks as this job left it` });
  }
  if (refused.length) return { ok: false, refused, reverted: [] };

  const reverted = [];
  for (const c of changes) {
    if (c.kind === "create") store.deleteObject(c.objectId);
    else if (c.kind === "delete") store.putObject({ id: c.objectId, ...c.before });  // put back what was deleted
    else store.putObject({ id: c.objectId, ...c.before });
    reverted.push({ kind: c.kind, objectId: c.objectId });
  }
  store.putJob({ ...job, state: "undone", changed_at: at });
  return { ok: true, reverted, refused: [] };
}

// The record names the fields it changed. Those fields, and only those, must still be
// exactly as the record says - the store's own row id is bookkeeping, not data.
function same(current, recorded) {
  // A delete is recorded as: there was this, and now there is nothing. Undo can take that
  // back only if the row is still absent - if the id was reused, it is not the same thing.
  if (recorded === null) return current === null;
  if (!current || typeof current !== "object") return false;
  const data = Object.keys(current).filter((k) => k !== "id");
  const rec = Object.keys(recorded ?? {});
  if (data.length !== rec.length) return false;
  return rec.every((k) => current[k] === recorded[k]);
}

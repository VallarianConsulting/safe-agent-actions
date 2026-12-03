// The store is an interface, not a database. Everything here runs against an in-memory
// double; the same two-phase claim is what a guarded UPDATE does in Postgres (see the
// README). `guard: false` exists for one purpose: to prove the guard can fail.
export class InMemoryStore {
  constructor(opts = {}) {
    this.guard = opts.guard !== false;
    this.jobs = new Map();
    this.objects = new Map();
    this.changes = [];
    this.keys = new Map();
  }

  putJob(job) { this.jobs.set(job.id, { ...job }); return this.jobs.get(job.id); }
  getJob(id) { return this.jobs.get(id) ?? null; }
  putObject(o) { this.objects.set(o.id, { ...o }); return this.objects.get(o.id); }
  getObject(id) { return this.objects.get(id) ?? null; }
  deleteObject(id) { return this.objects.delete(id); }
  recordChange(c) { this.changes.push({ ...c }); return c; }
  changesFor(jobId) { return this.changes.filter((c) => c.jobId === jobId); }
  addKey(k) { this.keys.set(k.id, { ...k }); return this.keys.get(k.id); }
  getKey(id) { return this.keys.get(id) ?? null; }

  // Two-phase on purpose: read what you expect, then write only if it is still what
  // you expected. A single read-then-write is where two callers both "win".
  prepareClaim(id, { field, expect }) {
    const row = this.jobs.get(id);
    if (!row) return null;
    return { id, field, expect, saw: row[field] };
  }

  claim(token, value) {
    const row = this.jobs.get(token.id);
    if (!row) return { ok: false, reason: "row not found" };
    if (this.guard && row[field0(token)] !== undefined && row[field0(token)] !== token.expect) {
      return { ok: false, reason: "already claimed", lostTo: row[field0(token)] };
    }
    row[field0(token)] = value;
    row.version = (row.version ?? 0) + 1;
    return { ok: true, job: row };
  }

  compareAndSwapJob(id, expectedState, patch) {
    const row = this.jobs.get(id);
    if (!row) return { ok: false, reason: "job not found" };
    if (this.guard && row.state !== expectedState) {
      return { ok: false, reason: "state-changed", job: row };
    }
    Object.assign(row, patch);
    row.version = (row.version ?? 0) + 1;
    return { ok: true, job: row };
  }
}

const field0 = (t) => t.field;

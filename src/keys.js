// A key belongs to one job and one scope, and it expires. A key that can read must not be
// able to write; a key for another job must not be able to do anything at all.
import { redactValue } from "./redactor.js";

export function issueKey(store, jobId, { scope, ttlMinutes = 30, at = 0 }, log) {
  const key = { id: `key-${store.keys.size + 1}`, job: jobId, scope, issued_at: at, expires_at: at + ttlMinutes * 60, expired: false };
  store.addKey(key);
  if (log) log.record({ action: "key_issue", job: jobId, at, outcome: "ok", detail: redactValue({ scope, ttl_minutes: ttlMinutes }) });
  return key;
}

export function useKey(store, id, { jobId, scope, at = 0 }, log) {
  const key = store.getKey(id);
  if (!key) return refusal(log, "key not found", jobId, at);
  if (key.job !== jobId) return refusal(log, `key belongs to ${key.job}, not ${jobId}`, jobId, at);
  if (key.expired || at > key.expires_at) return refusal(log, "key expired", jobId, at);
  if (scope !== key.scope) return refusal(log, `key scope is ${key.scope}, not ${scope}`, jobId, at);
  return { ok: true, key };
}

export function sweepExpired(store, { at = 0 }, log) {
  let n = 0;
  for (const k of store.keys.values()) {
    if (!k.expired && at > k.expires_at) { k.expired = true; n += 1; if (log) log.record({ action: "key_expire", job: k.job, at, outcome: "ok", reason: `expired key ${k.id}` }); }
  }
  return n;
}

function refusal(log, reason, jobId, at) {
  if (log) log.record({ action: "key_use", job: jobId, actor: null, at, outcome: "refused", reason });
  return { ok: false, reason };
}

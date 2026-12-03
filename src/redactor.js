// Credential-shaped values are cut before anything is stored for display. Key names alone
// are not enough: a token sitting in an ordinary value passed straight through.
// A snapshot that undo needs is NOT redacted - undo needs the exact values.
export const REDACTED = "[redacted]";

const SECRET_KEY = /token|key|secret|password|authorization|credential/i;

export const SHAPES = [
  /(?<=Bearer\s)[A-Za-z0-9._~+\/=-]{8,}/gi,
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{12,}/g,
  /\bshp(?:at|ca|ss|pa)_[A-Za-z0-9]{16,}/g,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
];

export function redactValue(value, { forSnapshot = false } = {}) {
  if (forSnapshot) return value;
  if (typeof value === "string") {
    const cut = value.replace(SHAPES[0], REDACTED);
    return SHAPES.slice(1).reduce((s, re) => s.replace(re, REDACTED), cut);
  }
  if (Array.isArray(value)) return value.map((v) => redactValue(v, { forSnapshot }));
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = SECRET_KEY.test(k) ? REDACTED : redactValue(v, { forSnapshot });
    return out;
  }
  return value;
}

export function redact(obj, opts = {}) { return redactValue(obj, opts); }

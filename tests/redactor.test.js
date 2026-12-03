import test from "node:test";
import assert from "node:assert/strict";
import { redact, redactValue, REDACTED } from "../src/redactor.js";

test("credential-shaped key names are redacted", () => {
  const out = redact({ id: "job-1", api_key: "sk-abcdefghijklmnopqrstuvwxyz1234", note: "ok" });
  assert.equal(out.api_key, REDACTED);
  assert.equal(out.note, "ok");
});

test("a credential sitting in an ordinary value is redacted too", () => {
  // This was the real defect: the app's own redactor only looked at key names.
  const out = redact({ settings: { header: "Authorization: Bearer sk-abcdefghijklmnopqrstuvwxyz1234", label: "shop" } });
  // the credential shape is cut, the rest of the line is kept: that is what a reader needs
  assert.match(out.settings.header, /Bearer \[redacted\]/);
  assert.equal(out.settings.label, "shop");
});

test("the snapshot undo needs is not redacted", () => {
  const before = { price: 10, token: "sk-abcdefghijklmnopqrstuvwxyz1234" };
  assert.deepEqual(redactValue(before, { forSnapshot: true }), before);
  assert.equal(redactValue(before).token, "[redacted]");
});

test("nothing is redacted when nothing matches", () => {
  assert.deepEqual(redact({ id: "job-1", title: "Widget price fix" }), { id: "job-1", title: "Widget price fix" });
});

test("a plain number or boolean is left alone", () => {
  assert.equal(redactValue({ n: 5 }).n, 5);
  assert.equal(redactValue({ b: true }).b, true);
});

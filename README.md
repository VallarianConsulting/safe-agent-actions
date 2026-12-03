# safe-agent-actions

An agent that changes things needs three separate answers, and they are usually written as
one. This separates them: what the agent is **allowed to write**, what it must **ask for
first**, and what it can **take back**. Plus the two things that make it auditable: a record
of every action including the ones that were refused, and credential values cut before
anything is stored for display.

It came out of an app where a "fix" is applied after a human approves a quote. The defects
this repo exists to prevent were real ones: two people approving the same job both thought
they won; an undo overwrote a change someone else made after the fact; a token sitting in an
ordinary value passed straight through a redactor that only looked at key names.

No database, no network, no dependencies. Everything external is behind an interface with an
in-memory double, so the whole suite runs with `node --test` on a clean clone.

## How it works

- **states** — one legal-transition table. Every move states the state the caller actually
  saw; nothing is written unless both the guard and the legality hold. `reported`, `failed`
  and `denied` are terminal, and `undone -> awaiting_approval` is the only re-fix path.
- **approval** — a claim, not a flag. Read what you expect, then write only if it is still
  what you expected. The loser is told who won instead of being left believing they approved
  something.
- **undo** — takes back exactly what *this job* recorded, and only if each object still
  looks the way the job left it. All-or-nothing: half a job taken back is worse than none.
- **redactor** — key names and value shapes. A snapshot that undo needs is not redacted:
  undo needs the exact values, which is why the display copy and the snapshot are different
  paths.
- **keys** — a key belongs to one job and one scope and it expires. A read-only key cannot
  write; a key for another job cannot do anything at all.
- **audit** — one line per action, refusals included, values cut on the way in.
- **store** — an interface. The in-memory double has a `guard: false` switch, used in the
  tests to prove each guard can fail. A control that never fails is not proof.

## Running it

```bash
node --test tests/*.test.js
node examples/demo.mjs
```

Nothing to install. Node 18 or newer.

## Example (real output of `node examples/demo.mjs`)

path intake -> triage -> reported -> failed -> quoted -> awaiting_approval -> fixing -> verifying -> done -> undone -> denied
approval alice: {"ok":true,"job":{"id":"job-7","state":"quoted","version":4,"changed_at":2,"approved_by":"alice","approved_at":3}}
approval bob: {"ok":false,"reason":"already claimed","lostTo":"alice"}
key use, same job: {"ok":true,"key":{"id":"key-1","job":"job-7","scope":"write","issued_at":6,"expires_at":1806,"expired":false}}
key use, other job: {"ok":false,"reason":"key belongs to job-7, not job-8"}
undo: {"ok":false,"refused":[{"kind":"update","objectId":"page-3","reason":"object page-3 no longer looks as this job left it"}],"reverted":[]}
undo, again: {"ok":true,"reverted":[{"kind":"update","objectId":"page-3"}],"refused":[]}
expired keys swept: 1

what a reader sees:
what a reader sees: {"job":"job-7","settings":{"header":"Authorization: Bearer [redacted]","label":"shop"}}

audit:
3 approval job-7 ok
4 approval job-7 refused already claimed
6 key_issue job-7 ok
null key_use job-8 refused key belongs to job-7, not job-8
3600 key_expire job-7 ok expired key key-1
```

## The write this models

The in-memory double is the same shape as the guarded statement in a real store, and the
reason it is written this way is the race:

```sql
-- one caller wins, the other gets 0 rows and is told so
UPDATE jobs
   SET approved_by = $1, approved_at = $2, state = 'awaiting_approval'
 WHERE id = $3
   AND approved_by IS NULL          -- the state the caller said it saw
   AND state = 'quoted';            -- and the state it is still in

-- Row-level security is not optional here: the update is allowed only for the tenant that
-- owns the job. A guard that compares state without scoping to the row's owner lets a
-- different tenant's job be claimed by the wrong caller.
```

## Test results

```
29 passed, 0 failed
```

Covered, with a control that proves each guard can fail: an illegal transition is refused and
nothing is written; a write that states a state it did not see is refused while the same write
without the guard lands; two concurrent approvals of one job and only one wins; a re-fix after
an undo needs a new approval; undo refuses an object someone else changed and applies nothing;
undo is refused outside the window and allowed inside it; a change the job did not record is
never touched; redaction catches value shapes and not only key names, and leaves a snapshot
whole; a key cannot be used for another job, another scope, or after it expires, and the
sweeper expires exactly the expired ones; refusals appear in the audit, including who won the
race.

## Layout

```
src/     states.js approval.js undo.js redactor.js keys.js audit.js store.js index.js
tests/   one file per area, plus a test that runs the demo
examples/demo.mjs
```

MIT licensed.

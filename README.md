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
- **undo** — only a job that is finished can be undone: taking back half of a job that is
  still working is not an undo. It takes back exactly what *this job* recorded, and only if
  each object still looks the way the job left it. A delete is undone by putting the row back,
  which is the one case where "still as it was left" means "still absent" - if the id was
  reused by someone else, undo refuses instead of overwriting their work. All-or-nothing:
  half a job taken back is worse than none.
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

```
A job, from start to finish. Nothing here is real data.

1. The legal moves, read as a table rather than one journey:
   intake -> triage
   triage -> reported, quoted, failed
   quoted -> awaiting_approval, failed
   awaiting_approval -> fixing, denied, failed
   fixing -> verifying, failed
   verifying -> done, failed
   done -> undone, failed
   undone -> awaiting_approval
   reported -> no exit (terminal)
   failed -> no exit (terminal)
   denied -> no exit (terminal)

2. Intake, triage, quote.

3. Two people approve the same job at the same moment. The claim is read-then-write, so only one wins.
   alice wins: true
   bob is refused and told who won: already claimed (lost to alice)

4. A key for this job only. It works for job-7, and is refused for another job.
   same job, write scope: true
   another job: key belongs to job-7, not job-8
   read-only key asked to write: key scope is write, not read

5. The job writes, and records exactly what it changed.

6. A job that is still working cannot be undone. Half a job taken back is not an undo.
   job-9 is mid-write: only a job that is done can be undone (this one is fixing)

7. Job-7 is finished, so it can be undone - but the page is not as the job left it.
   someone else changed it in between, so nothing is applied:
   object page-3 no longer looks as this job left it

8. Put the page back exactly as job-7 left it, and the same undo now applies.
   applied: update page-3, delete note-4
   page-3 is back to price 12, and note-4 is put back because the job deleted it

9. An expired key is refused, and the sweeper takes exactly the expired one.
   at 31 minutes: key expired
   swept: 1

10. what a reader sees: the credential is cut, the rest of the line is kept.
   {"job":"job-7","settings":{"header":"Authorization: Bearer [redacted]","label":"shop"}}

11. The trail, including what did not happen:
   t=20 alice approval job=job-7 ok
   t=21 bob approval job=job-7 refused (already claimed, lost to alice)
   t=23 system key_issue job=job-7 ok
   t=24 system key_use job=job-8 refused (key belongs to job-7, not job-8)
   t=25 system key_use job=job-7 refused (key scope is write, not read)
   t=1882 system key_use job=job-7 refused (key expired)
   t=1882 system key_expire job=job-7 ok (expired key key-1)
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
34 passed, 0 failed
```

Covered, with a control that proves each guard can fail: an illegal transition is refused and
nothing is written; a write that states a state it did not see is refused while the same write
without the guard lands; two concurrent approvals of one job and only one wins; a re-fix after
an undo needs a new approval; undo refuses an object someone else changed and applies nothing;
undo is refused for a job that is still fixing and allowed for one that is done; undo is refused outside the window and allowed inside it; a delete the job made is put back, and refused if the id was reused; a change the job did not record is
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

// One line per action, including the actions that did not happen. An investigator has to be
// able to see a refusal. Values are cut on the way in, the same way the app cuts them
// before storing anything for display.
import { redactValue } from "./redactor.js";

export class AuditLog {
  constructor() { this.entries = []; }

  record({ action, job, actor, at, outcome, reason, lost_to, detail }) {
    const line = { action, job, actor: actor ?? null, at: at ?? null, outcome,
                   reason: redactValue(reason ?? ""), lost_to: lost_to ?? null };
    if (detail !== undefined) line.detail = redactValue(detail);
    this.entries.push(line);
    return line;
  }

  lines() { return this.entries; }
}

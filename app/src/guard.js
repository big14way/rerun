// Rerun opens only web addresses that the bug report itself gives. These
// helpers are kept free of Jira calls so they can be tested on their own.

const lines = (steps) =>
  String(steps ?? '')
    .split(/\r?\n|\\n/)
    .map((line) => line.trim())
    .filter(Boolean);

// The host names the steps would open. `bad` is the first target that is not
// a full http(s) address, or null.
export function openTargets(steps) {
  const hosts = [];
  for (const line of lines(steps)) {
    const match = line.replace(/`/g, '').match(/^(?:\d+[.)]\s*)?open\s+(.+)$/i);
    if (!match) continue;
    const target = match[1].trim().replace(/^"|"$/g, '');
    try {
      const url = new URL(target);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('not web');
      hosts.push(url.hostname.toLowerCase());
    } catch {
      return { hosts, bad: target };
    }
  }
  return { hosts, bad: null };
}

// Every host name written anywhere in the report's text.
export function hostsWritten(reportText) {
  const found = new Set();
  const text = String(reportText ?? '').toLowerCase();
  for (const match of text.matchAll(/(?:https?:\/\/)?((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,})(?::\d+)?/g)) {
    found.add(match[1]);
  }
  return found;
}

const bare = (host) => host.replace(/^www\./, '');

// The first host the steps would open that the report does not give, or null.
// A host must match a written one exactly ("www." aside): part of a longer
// name, or a different subdomain, does not count.
export function unlistedHost(hosts, reportText) {
  const written = new Set([...hostsWritten(reportText)].map(bare));
  return hosts.find((host) => !written.has(bare(host))) ?? null;
}

// Whether a replay asked for now repeats one that is running or just ended.
// `earlier` is the note kept on the work item: { hash, startedAt, done }.
// A call that never finished (Jira stops a function after 25 seconds) only
// counts as running for half a minute; a finished one counts for two minutes.
export const SAME_RUN_MS = 2 * 60 * 1000;
export const RUNNING_MS = 30 * 1000;

export function repeatOf(earlier, hash, now) {
  if (!earlier || !earlier.hash || earlier.hash !== hash) return null;
  const age = now - (earlier.startedAt ?? 0);
  if (earlier.done) return age < SAME_RUN_MS ? 'done' : null;
  return age < RUNNING_MS ? 'running' : null;
}

// What a log line may carry. In development everything, to see what the
// agent tried. Anywhere else nothing from the customer's site: no work item
// keys, no steps, no page text, only what happened and how long it took.
const PLAIN = new Set(['ok', 'verdict', 'ms', 'status', 'looks', 'state', 'noAddress', 'noSteps']);

export function logFields(fields, environment) {
  if (environment === 'DEVELOPMENT') return fields;
  return Object.fromEntries(Object.entries(fields).filter(([name]) => PLAIN.has(name)));
}

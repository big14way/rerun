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

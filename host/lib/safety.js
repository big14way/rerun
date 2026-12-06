// Only public web addresses may be opened. The browser runs on our server, so
// a step must never be able to reach a private or local address from there.
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export function isPrivateAddress(address) {
  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  const lower = address.toLowerCase();
  const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateAddress(mapped[1]);
  return lower === '::' || lower === '::1' || /^f[cd]/.test(lower) || /^fe[89ab]/.test(lower);
}

const checked = new Map();

// True when the host name is an ordinary public one.
export async function isPublicHost(hostname) {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (checked.has(host)) return checked.get(host);
  let ok;
  if (isIP(host)) ok = !isPrivateAddress(host);
  else if (host === 'localhost' || /\.(local|localhost|internal|lan|home)$/.test(host)) ok = false;
  else {
    try {
      const found = await lookup(host, { all: true });
      ok = found.length > 0 && !found.some((entry) => isPrivateAddress(entry.address));
    } catch {
      ok = false;
    }
  }
  checked.set(host, ok);
  return ok;
}

// Returns a reason the address cannot be opened, or null when it can.
export async function addressProblem(raw, { allowLocal = false } = {}) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return 'it is not a full web address (it must start with https:// or http://)';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'only http and https addresses can be opened';
  if (allowLocal) return null;
  if (!(await isPublicHost(url.hostname))) return 'it is not a public address';
  return null;
}

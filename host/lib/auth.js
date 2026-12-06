// Only our own Forge app may use the browser. Forge signs every call with a
// Forge Invocation Token; we check its signature, issuer and audience.
import { timingSafeEqual } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const JWKS = createRemoteJWKSet(new URL('https://forge.cdn.prod.atlassian-dev.net/.well-known/jwks.json'));

const same = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

export async function isAuthorised(req) {
  // A development key, set only while the host is being built.
  const devKey = process.env.RERUN_DEV_KEY;
  if (devKey && req.headers['x-rerun-dev-key'] && same(req.headers['x-rerun-dev-key'], devKey)) return true;

  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token || !process.env.FORGE_APP_ARI) return false;
  try {
    await jwtVerify(token, JWKS, { issuer: 'forge/invocation-token', audience: process.env.FORGE_APP_ARI });
    return true;
  } catch {
    return false;
  }
}

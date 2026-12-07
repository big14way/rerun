// Only our own Forge app may use the browser. Forge signs every call with a
// Forge Invocation Token; we check its signature, issuer and audience.
import { createRemoteJWKSet, jwtVerify } from 'jose';

const JWKS = createRemoteJWKSet(new URL('https://forge.cdn.prod.atlassian-dev.net/.well-known/jwks.json'));

export async function isAuthorised(req) {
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

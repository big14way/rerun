import { invokeRemote } from '@forge/api';

// Sends steps to the browser service. Forge signs the call, and the service
// accepts calls from this app only.
export async function callHost(path, steps) {
  const first = await send(path, steps);
  // A browser that failed to start is worth one more try: it is usually two
  // calls arriving at a cold service at the same moment.
  if (first.ok === false && /could not be started/.test(first.problem ?? '')) return send(path, steps);
  return first;
}

async function send(path, steps) {
  try {
    const response = await invokeRemote('browser-host', {
      path,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ steps }),
    });
    if (!response.ok) return { ok: false, problem: `The browser service answered ${response.status}. Try again in a minute.` };
    return await response.json();
  } catch (error) {
    console.error(JSON.stringify({ event: 'host-error', message: String(error?.message ?? error).slice(0, 300) }));
    return { ok: false, problem: 'The browser service could not be reached. Try again in a minute.' };
  }
}

import { invokeRemote } from '@forge/api';

// Sends steps to the browser service. Forge signs the call, and the service
// accepts calls from this app only.
export async function callHost(path, steps) {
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

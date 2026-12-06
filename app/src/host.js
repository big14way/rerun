import { invokeRemote } from '@forge/api';

// Sends steps to the browser service. Forge signs the call, and the service
// accepts calls from this app only.
// Jira ends an action after 25 seconds. If the browser service has not
// answered by then there is nothing to show, so we stop waiting a little
// earlier and say so.
const WAIT_MS = 21000;

export async function callHost(path, steps) {
  const started = Date.now();
  const first = await send(path, steps, WAIT_MS);
  // A browser that failed to start is worth one more try: it is usually two
  // calls arriving at a cold service at the same moment.
  const spent = Date.now() - started;
  if (first.ok === false && /could not be started/.test(first.problem ?? '') && spent < 6000) {
    return send(path, steps, WAIT_MS - spent);
  }
  return first;
}

async function send(path, steps, waitMs) {
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ ok: false, problem: 'The browser took too long to answer. Try again with fewer steps.' }), waitMs);
  });
  try {
    return await Promise.race([ask(path, steps), late]);
  } finally {
    clearTimeout(timer);
  }
}

async function ask(path, steps) {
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

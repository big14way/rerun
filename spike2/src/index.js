import api, { route } from '@forge/api';

const HOST = 'https://host-test-five.vercel.app';
const log = (event, fields = {}) => console.log(JSON.stringify({ event, ...fields }));

// Called by the Rovo agent. Asks the browser host to replay the steps, then
// attaches the recording to the work item and comments with the result.
export async function replayBug(payload) {
  const key = String(payload.issueKey ?? payload.context?.jira?.issueKey ?? '').trim().toUpperCase();
  log('replay-called', {
    key,
    payloadKeys: Object.keys(payload ?? {}),
    contextKeys: Object.keys(payload?.context ?? {}),
    jiraKeys: Object.keys(payload?.context?.jira ?? {}),
  });
  if (!/^[A-Z][A-Z0-9]+-\d+$/.test(key)) {
    return { ok: false, error: 'Need a work item key such as MOBL-58.' };
  }

  const started = Date.now();
  const response = await api.fetch(`${HOST}/api/run?inline=1`);
  if (!response.ok) {
    log('host-failed', { status: response.status });
    return { ok: false, error: `The browser host answered ${response.status}.` };
  }
  const run = await response.json();
  log('host-done', { ms: Date.now() - started, reproduced: run.reproduced, videoBytes: run.videoBytes });

  const video = Buffer.from(run.videoBase64, 'base64');
  const boundary = `----rerun${Date.now()}`;
  const body = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="rerun-${key}.mp4"\r\n` +
        'Content-Type: video/mp4\r\n\r\n',
    ),
    video,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  const upload = await api.asApp().requestJira(route`/rest/api/3/issue/${key}/attachments`, {
    method: 'POST',
    headers: {
      'X-Atlassian-Token': 'no-check',
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
    },
    body,
  });
  log('attach', { status: upload.status });

  const text = run.reproduced
    ? `Reproduced. After the last step the page showed "${run.totalText}". Recording attached: rerun-${key}.mp4`
    : `Could not reproduce. After the last step the page showed "${run.totalText}". Recording attached: rerun-${key}.mp4`;
  const comment = await api.asApp().requestJira(route`/rest/api/3/issue/${key}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
    }),
  });
  log('comment', { status: comment.status });

  return {
    ok: upload.ok,
    reproduced: run.reproduced,
    seenOnScreen: run.totalText,
    recordingAttached: upload.ok,
    commentAdded: comment.ok,
    secondsTaken: Math.round((Date.now() - started) / 1000),
  };
}

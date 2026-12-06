import { callHost } from './host.js';
import { attach, buildComment, comment, reportText } from './jira.js';

const log = (event, fields = {}) => console.log(JSON.stringify({ event, ...fields }));
const lines = (steps) =>
  String(steps ?? '')
    .split(/\r?\n|\\n/)
    .map((line) => line.trim())
    .filter(Boolean);

const keyOf = (payload) => String(payload.issueKey ?? payload.context?.jira?.issueKey ?? '').trim().toUpperCase();
const KEY = /^[A-Z][A-Z0-9_]+-\d+$/;

// Rerun opens only addresses that the report itself gives. Returns the
// reason to refuse, or null when every address in the steps is in the report.
async function addressProblem(key, steps) {
  const hosts = [];
  for (const line of lines(steps)) {
    const match = line.replace(/`/g, '').match(/^(?:\d+[.)]\s*)?open\s+"?(\S+?)"?$/i);
    if (!match) continue;
    try {
      hosts.push(new URL(match[1]).hostname.toLowerCase());
    } catch {
      // The browser service reports addresses it cannot read.
    }
  }
  if (hosts.length === 0) return null;
  const report = await reportText(key);
  if (report === null) return `Work item ${key} could not be read.`;
  const missing = hosts.find((host) => !report.includes(host));
  if (!missing) return null;
  return (
    `The address ${missing} is not written in work item ${key}. Rerun only opens addresses that the report gives. ` +
    'Do not try another address. Tell the person that the report needs the address of the page where the bug happens.'
  );
}

// Action: run the steps without recording and describe the page.
export async function lookAtPage(payload) {
  const started = Date.now();
  const key = keyOf(payload);
  if (!KEY.test(key)) return { ok: false, problem: 'Need the work item key, for example MOBL-58.' };
  const refused = await addressProblem(key, payload.steps);
  if (refused) {
    log('look-refused', { key, steps: lines(payload.steps) });
    return { ok: false, problem: refused };
  }
  const result = await callHost('/api/look', payload.steps);
  log('look', { ms: Date.now() - started, ok: result.ok, verdict: result.verdict, problem: result.problem, steps: lines(payload.steps), key });
  if (!result.ok) return result;
  return {
    ok: true,
    steps: result.steps.map((step) => ({ step: step.text, result: step.ok ? step.note : `FAILED: ${step.note}` })),
    stepsNotRun: result.stepsNotRun,
    pageNow: result.screen,
    errorsThePageLogged: result.pageErrors,
    alertsShown: result.alerts,
  };
}

// Action: run the steps with recording, attach the video, comment, report.
export async function replayBug(payload) {
  const started = Date.now();
  const key = keyOf(payload);
  if (!KEY.test(key)) return { ok: false, problem: 'Need the work item key, for example MOBL-58.' };
  const refused = await addressProblem(key, payload.steps);
  if (refused) {
    log('run-refused', { key, steps: lines(payload.steps) });
    return { ok: false, problem: refused };
  }

  const run = await callHost('/api/run', payload.steps);
  log('run', { key, ms: Date.now() - started, ok: run.ok, verdict: run.verdict, problem: run.problem, steps: lines(payload.steps) });
  if (!run.ok) return run;

  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
  const files = [];
  if (run.videoBase64) files.push({ name: `rerun-${key}-${stamp}.mp4`, type: 'video/mp4', data: Buffer.from(run.videoBase64, 'base64') });
  if (run.screenshotBase64) files.push({ name: `rerun-${key}-${stamp}.jpg`, type: 'image/jpeg', data: Buffer.from(run.screenshotBase64, 'base64') });

  let attached = false;
  if (files.length) {
    const status = await attach(key, files);
    attached = status === 200;
    log('attach', { key, status });
  }
  const commentStatus = await comment(key, buildComment(run, lines(payload.steps), attached ? files.map((file) => file.name) : []));
  log('comment', { key, status: commentStatus, ms: Date.now() - started });

  return {
    ok: true,
    verdict: run.verdict,
    summary: run.summary,
    steps: run.steps.map((step) => ({ step: step.text, result: step.ok ? step.note : `FAILED: ${step.note}` })),
    stepsNotRun: run.stepsNotRun,
    errorsThePageLogged: run.pageErrors,
    recordingAttached: attached,
    commentAdded: commentStatus === 201,
  };
}

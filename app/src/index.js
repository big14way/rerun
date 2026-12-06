import { callHost } from './host.js';
import { attach, buildComment, comment } from './jira.js';

const log = (event, fields = {}) => console.log(JSON.stringify({ event, ...fields }));
const lines = (steps) =>
  String(steps ?? '')
    .split(/\r?\n|\\n/)
    .map((line) => line.trim())
    .filter(Boolean);

// Action: run the steps without recording and describe the page.
export async function lookAtPage(payload) {
  const started = Date.now();
  const result = await callHost('/api/look', payload.steps);
  log('look', { ms: Date.now() - started, ok: result.ok, verdict: result.verdict, lines: lines(payload.steps).length });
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
  const key = String(payload.issueKey ?? payload.context?.jira?.issueKey ?? '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]+-\d+$/.test(key)) return { ok: false, problem: 'Need a work item key such as MOBL-58.' };

  const run = await callHost('/api/run', payload.steps);
  log('run', { key, ms: Date.now() - started, ok: run.ok, verdict: run.verdict });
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

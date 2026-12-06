import { createHash } from 'node:crypto';
import { openTargets, unlistedHost } from './guard.js';
import { callHost } from './host.js';
import {
  attach,
  bugTypeId,
  buildComment,
  comment,
  countLook,
  createWorkItem,
  lastCommentText,
  missingComment,
  readRun,
  reportText,
  resetLooks,
  writeRun,
} from './jira.js';
import { SAMPLES, sampleDescription } from './samples.js';

const log = (event, fields = {}) => console.log(JSON.stringify({ event, ...fields }));
const lines = (steps) =>
  String(steps ?? '')
    .split(/\r?\n|\\n/)
    .map((line) => line.trim())
    .filter(Boolean);

const keyOf = (payload) => String(payload.issueKey ?? payload.context?.jira?.issueKey ?? '').trim().toUpperCase();
const KEY = /^[A-Z][A-Z0-9_]+-\d+$/;
const MAX_LOOKS = 6;
const SAME_RUN_MS = 2 * 60 * 1000;
const RUNNING_MS = 30 * 1000;
const DONE = 'Finished. This work item needs no more actions from you. Do not call look-at-page, replay-bug or report-missing-details again. Reply to the person with the summary and stop.';

// Rerun opens only addresses that the report itself gives. Returns the
// reason to refuse, or null when every address in the steps is in the report.
async function addressProblem(key, steps) {
  // Once our request for the address is on the work item, there is nothing
  // left for the agent to do but say so.
  const asked = (await lastCommentText(key)).startsWith('Rerun: Not run.');
  const stop = asked
    ? 'STOP. The work item already has a comment asking for the address. Do not call any action again. ' +
      'Reply to the person only: "I can\'t reproduce this yet. The report doesn\'t say which page to open. ' +
      'I left a comment asking for the address."'
    : 'STOP. Do not call look-at-page or replay-bug again for this work item, and do not try another address. ' +
      'Call report-missing-details with missingAddress set to true.';
  const { hosts, bad } = openTargets(steps);
  if (bad !== null) return `"${bad}" is not a web address from the report. ${stop}`;
  if (hosts.length === 0) return null;
  const report = await reportText(key);
  if (report === null) return `Work item ${key} could not be read.`;
  const missing = unlistedHost(hosts, report);
  if (!missing) return null;
  return `The address ${missing} is not written in work item ${key}. Rerun only opens addresses that the report gives. ${stop}`;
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
  const looks = await countLook(key);
  if (looks > MAX_LOOKS) {
    log('look-capped', { key, looks });
    return {
      ok: false,
      problem:
        `You have looked ${MAX_LOOKS} times, which is the limit for one work item. Do not call look-at-page again. ` +
        'Call replay-bug now with the steps you have. Where the page had nothing matching what the reporter ' +
        'described, keep the step as the reporter wrote it.',
    };
  }
  const result = await callHost('/api/look', payload.steps);
  log('look', { ms: Date.now() - started, ok: result.ok, verdict: result.verdict, problem: result.problem, steps: lines(payload.steps), key, looks });
  if (!result.ok) return { ...result, looksLeft: MAX_LOOKS - looks };
  return {
    ok: true,
    looksLeft: MAX_LOOKS - looks,
    caution: result.caution ?? undefined,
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

  // The same steps, asked for again while they are running or just after:
  // do not record and comment twice.
  const hash = createHash('sha256').update(lines(payload.steps).join('\n')).digest('hex').slice(0, 16);
  const earlier = await readRun(key);
  // A call that never finished (Jira stops a function after 25 seconds) only
  // counts as running for half a minute.
  const age = started - (earlier?.startedAt ?? 0);
  if (earlier?.hash === hash && age < (earlier.done ? SAME_RUN_MS : RUNNING_MS)) {
    log('run-repeat', { key, done: earlier.done === true });
    return earlier.done
      ? { ok: true, verdict: earlier.verdict, summary: earlier.summary, commentAdded: true, next: DONE }
      : {
          ok: true,
          summary: 'This replay is already running. Its result will be on the work item as a comment in a few seconds.',
          next: DONE,
        };
  }
  await writeRun(key, { hash, startedAt: started, done: false });

  const run = await callHost('/api/run', payload.steps);
  log('run', { key, ms: Date.now() - started, ok: run.ok, verdict: run.verdict, problem: run.problem, steps: lines(payload.steps) });
  if (!run.ok) {
    await writeRun(key, { hash: '', startedAt: 0, done: true });
    return run;
  }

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
  await resetLooks(key);
  // Only a run whose comment reached the work item counts as done; otherwise
  // the same steps may be run again.
  await writeRun(
    key,
    commentStatus === 201
      ? { hash, startedAt: started, done: true, verdict: run.verdict, summary: run.summary }
      : { hash: '', startedAt: 0, done: true },
  );

  return {
    ok: true,
    verdict: run.verdict,
    summary: run.summary,
    steps: run.steps.map((step) => ({ step: step.text, result: step.ok ? step.note : `FAILED: ${step.note}` })),
    stepsNotRun: run.stepsNotRun,
    errorsThePageLogged: run.pageErrors,
    recordingAttached: attached,
    commentAdded: commentStatus === 201,
    next: DONE,
  };
}

// Action: the report cannot be replayed as written. Says so on the work item,
// in fixed words, so the reporter knows what to add.
export async function reportMissing(payload) {
  const key = keyOf(payload);
  if (!KEY.test(key)) return { ok: false, problem: 'Need the work item key, for example MOBL-58.' };
  const noAddress = payload.missingAddress === true || payload.missingAddress === 'true';
  const noSteps = payload.missingSteps === true || payload.missingSteps === 'true';
  log('missing-called', { key, noAddress, noSteps });
  if (!noAddress && !noSteps) return { ok: false, problem: 'Say what is missing: the address, the steps, or both.' };

  const report = await reportText(key);
  if (report === null) return { ok: false, problem: `Work item ${key} could not be read.` };
  if (noAddress && /https?:\/\//.test(report)) {
    return { ok: false, problem: `Work item ${key} does contain a web address. Use that address in the steps.` };
  }
  const what = [
    noAddress ? 'the address of the page where the bug happens (starting with https://)' : null,
    noSteps ? 'what the reporter did on the page before the bug showed' : null,
  ].filter(Boolean);
  const summary = `Not run. The report does not give ${what.join(', or ')}. A comment asking for it is on ${key}.`;
  // Ask once. If our request is still the newest comment, do not repeat it.
  if ((await lastCommentText(key)).startsWith('Rerun: Not run.')) return { ok: true, summary, next: DONE };
  const status = await comment(key, missingComment(what));
  log('missing', { key, noAddress, noSteps, status });
  return { ok: status === 201, summary, next: DONE };
}

// Action: file the three sample bug reports in a space, for a first try.
export async function fileSamples(payload) {
  const fromKey = keyOf(payload).split('-')[0];
  const projectKey = String(payload.projectKey ?? payload.context?.jira?.projectKey ?? fromKey ?? '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]+$/.test(projectKey)) {
    return { ok: false, problem: 'Need the key of the space to file the sample bugs in, for example MOBL. Ask the person which space to use.' };
  }
  const typeId = await bugTypeId(projectKey);
  if (!typeId) return { ok: false, problem: `Space ${projectKey} was not found, or Rerun may not create work items in it.` };

  const filed = [];
  for (const sample of SAMPLES) {
    const made = await createWorkItem(projectKey, typeId, sample.summary, sampleDescription(sample));
    if (made.problem) {
      log('samples-failed', { projectKey, problem: made.problem });
      return { ok: false, problem: `Could not create a work item in ${projectKey}. ${made.problem}`, filedSoFar: filed };
    }
    filed.push({ key: made.key, summary: sample.summary, whatToExpect: `Rerun should find that this one ${sample.expect}.` });
  }
  log('samples', { projectKey, keys: filed.map((item) => item.key) });
  return {
    ok: true,
    filed,
    next:
      'Finished. Do not call any other action. Tell the person the three work item keys, and that on each one ' +
      'they can click Agents, pick Rerun and confirm once to see it replayed.',
  };
}

// Shared request handling for the two endpoints.
import { runSteps } from './engine.js';
import { isAuthorised } from './auth.js';
import { GRAMMAR, parseSteps } from './steps.js';

export async function handle(req, res, { record }) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, problem: 'Use POST.' });
  if (!(await isAuthorised(req))) return res.status(401).json({ ok: false, problem: 'Not authorised.' });

  let body = req.body ?? {};
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  const parsed = parseSteps(body.steps);
  if (parsed.problem) {
    return res.status(200).json({ ok: false, problem: parsed.problem, stepLanguage: GRAMMAR });
  }
  try {
    let ffmpegPath;
    if (record) ffmpegPath = process.env.FFMPEG_PATH ?? (await import('ffmpeg-static')).default;
    // Jira gives an agent's action 25 seconds in all. A recorded run also has
    // to build the video and be attached, so its steps get less.
    const result = await runSteps(parsed.steps, { record, ffmpegPath, budgetMs: record ? 14000 : 16000 });
    const { video, screenshot, ...report } = result;
    if (video) report.videoBase64 = video.toString('base64');
    if (screenshot) report.screenshotBase64 = screenshot.toString('base64');
    return res.status(200).json(report);
  } catch (error) {
    // The message is kept for fixing the engine; addresses are taken out of it.
    const message = String(error?.message ?? error).replace(/https?:\/\/\S+/g, '<address>').slice(0, 400);
    console.error(JSON.stringify({ event: 'engine-error', message }));
    return res.status(200).json({ ok: false, problem: 'The browser could not be started or stopped. Try again.' });
  }
}

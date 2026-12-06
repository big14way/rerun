// Screen recording. The browser sends a picture each time the page changes;
// we keep them with their times and build one MP4 at the end. So that a
// viewer can read each caption without the run itself having to wait, a
// picture can be given a "hold": extra seconds it stays on screen in the
// video only.
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const MAX_FRAMES = 900;

export class Recorder {
  #client;
  #frames = [];

  constructor(client) {
    this.#client = client;
  }

  async start() {
    this.#client.on('Page.screencastFrame', ({ data, sessionId }) => {
      if (this.#frames.length < MAX_FRAMES) this.#frames.push({ data: Buffer.from(data, 'base64'), at: Date.now() });
      this.#client.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    });
    await this.#client.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 72,
      maxWidth: 1280,
      maxHeight: 720,
      everyNthFrame: 2,
    });
  }

  // Takes a picture now and keeps it on screen for extra seconds in the video.
  async hold(seconds) {
    const { data } = await this.#client.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 72,
      optimizeForSpeed: true,
    });
    if (this.#frames.length < MAX_FRAMES) this.#frames.push({ data: Buffer.from(data, 'base64'), at: Date.now(), hold: seconds });
  }

  // Stops recording and returns { video, screenshot } as buffers. The last
  // picture is taken directly, so the final screen is never lost.
  async finish(page, ffmpegPath, lastHold = 1.6) {
    await this.#client.send('Page.stopScreencast').catch(() => {});
    const screenshot = Buffer.from(await page.screenshot({ type: 'jpeg', quality: 82 }));
    const frames = [...this.#frames, { data: screenshot, at: Date.now(), hold: lastHold }];

    const dir = await mkdtemp(join(tmpdir(), 'rerun-'));
    try {
      const lines = ['ffconcat version 1.0'];
      let kept = 0;
      for (const [i, frame] of frames.entries()) {
        const next = frames[i + 1];
        const shown = (next ? (next.at - frame.at) / 1000 : 0) + (frame.hold ?? 0);
        // Drop pictures that were replaced almost at once.
        if (shown < 0.05) continue;
        const name = `f${String(kept++).padStart(4, '0')}.jpg`;
        await writeFile(join(dir, name), frame.data);
        lines.push(`file '${name}'`, `duration ${shown.toFixed(3)}`);
        if (!next) lines.push(`file '${name}'`);
      }
      await writeFile(join(dir, 'list.txt'), lines.join('\n'));
      const out = join(dir, 'out.mp4');
      await run(ffmpegPath, [
        '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(dir, 'list.txt'),
        '-vf', 'fps=10,scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,format=yuv420p',
        '-c:v', 'libx264', '-preset', 'superfast', '-tune', 'stillimage', '-crf', '30', '-movflags', '+faststart', out,
      ]);
      return { video: await readFile(out), screenshot };
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }
}

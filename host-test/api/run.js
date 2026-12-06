// Browser-host test: start a headless browser, replay four fixed steps on the
// test shop while recording the screen, and report how long each part took.
import { execFile } from "node:child_process";
import { stat, readFile } from "node:fs/promises";
import { promisify } from "node:util";
import chromium from "@sparticuz/chromium";
import ffmpegPath from "ffmpeg-static";
import puppeteer from "puppeteer-core";

const exec = promisify(execFile);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function run(targetUrl, { local = false } = {}) {
  const t0 = Date.now();
  const ms = {};
  const browser = await puppeteer.launch({
    executablePath: local ? process.env.LOCAL_CHROME : await chromium.executablePath(),
    args: local ? [] : chromium.args,
    headless: true,
    defaultViewport: { width: 1280, height: 720 },
  });
  ms.launch = Date.now() - t0;
  const raw = `/tmp/run-${Date.now()}.webm`;
  const file = raw.replace(".webm", ".mp4");
  try {
    const page = await browser.newPage();
    const recorder = await page.screencast({ path: raw, ffmpegPath });
    const t1 = Date.now();
    await page.goto(targetUrl, { waitUntil: "load" });
    await pause(600);
    await page.click('button[data-add="Notebook"]');
    await pause(600);
    await page.click('button[data-remove="0"]');
    await pause(900);
    const totalText = await page.$eval("#total", (el) => el.textContent);
    ms.steps = Date.now() - t1;
    // Puppeteer's recorder only writes a frame once a later frame arrives, so
    // the final screen is lost unless one more repaint follows it.
    await page.evaluate(() => {
      const dot = document.createElement("div");
      dot.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;background:#fefefe";
      document.body.appendChild(dot);
    });
    await pause(250);
    const t2 = Date.now();
    await recorder.stop();
    // Jira and every browser play H.264 MP4; the bundled ffmpeg is too old for
    // Puppeteer's own MP4 mode, so convert the WebM here.
    await exec(ffmpegPath, ["-y", "-loglevel", "error", "-i", raw, "-c:v", "libx264", "-preset", "veryfast",
      "-pix_fmt", "yuv420p", "-movflags", "+faststart", file]);
    ms.encode = Date.now() - t2;
    ms.total = Date.now() - t0;
    const { size } = await stat(file);
    return { ok: true, totalText, reproduced: /NaN/.test(totalText), videoBytes: size, ms, file };
  } finally {
    await browser.close();
  }
}

export default async function handler(req, res) {
  try {
    const result = await run(`https://${req.headers.host}/shop.html`);
    if (req.query?.video === "1") {
      res.setHeader("content-type", "video/mp4");
      res.status(200).send(await readFile(result.file));
      return;
    }
    const { file, ...report } = result;
    if (req.query?.inline === "1") report.videoBase64 = (await readFile(file)).toString("base64");
    res.status(200).json({ ...report, region: process.env.VERCEL_REGION ?? null, node: process.version });
  } catch (error) {
    res.status(500).json({ ok: false, error: String(error?.message ?? error).slice(0, 600) });
  }
}

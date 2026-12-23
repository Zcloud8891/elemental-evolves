// Scale-pass proof: AI-vs-AI full match at 1920x1080 and 1280x800, screenshots, fps avg + 1% low, console errors.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "../dist");
const outDir = path.resolve(__dirname, "../../docs/proof/2026-12-23-scale-pass");
fs.mkdirSync(outDir, { recursive: true });
const MIME = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".txt": "text/plain", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json" };
const server = await new Promise((res) => {
  const s = http.createServer((req, rsp) => {
    let rel = (req.url || "/").split("?")[0].replace(/^\/preview-sub\/?/, "");
    if (!rel || rel === "/") rel = "index.html";
    const f = path.join(distDir, rel);
    if (!f.startsWith(distDir) || !fs.existsSync(f)) { rsp.writeHead(404); rsp.end(); return; }
    rsp.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" });
    fs.createReadStream(f).pipe(rsp);
  });
  s.listen(0, "127.0.0.1", () => res(s));
});
const port = server.address().port;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"] });

async function run(width, height) {
  const tag = width + "x" + height;
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  const consoleErrors = [], failedRequests = [];
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  page.on("pageerror", (e) => consoleErrors.push(String(e)));
  page.on("requestfailed", (r) => failedRequests.push(r.url()));
  page.on("response", (r) => { if (r.status() >= 400) failedRequests.push(r.url() + " " + r.status()); });
  await page.goto("http://127.0.0.1:" + port + "/preview-sub/?autoplay=1", { waitUntil: "networkidle0" });
  await sleep(4500);
  await page.evaluate(() => window.__eeRts.focusWorld(420, 1380, 1.05));
  await sleep(250);
  await page.screenshot({ path: path.join(outDir, "after-base-" + tag + ".png") });

  let battle = false, late = false, peak = null, measuring = 0, allFrames = [];
  const t0 = Date.now();
  let st;
  while (Date.now() - t0 < 15 * 60 * 1000) {
    st = await page.evaluate(() => window.__eeRts.getState());
    if (!battle && st.time >= 60 && st.battleFocus.intensity >= 4) {
      await page.evaluate((bf) => { window.__eeRts.focusWorld(bf.x, bf.y, 1.0); window.__eeRts.resetFpsWindow(); }, st.battleFocus);
      battle = true; measuring = Date.now();
    }
    if (battle && !peak && Date.now() - measuring >= 6000) {
      peak = await page.evaluate(() => window.__eeRts.getFpsAll ? window.__eeRts.getFpsAll() : null);
      const s2 = await page.evaluate(() => window.__eeRts.getState());
      peak = { ...(peak || {}), avg: s2.fpsAvg, p1Low: s2.fps1Low, frames: s2.frameCount, units: s2.fireUnits + s2.waterUnits, atSimTime: s2.time };
      await page.screenshot({ path: path.join(outDir, "after-battle-" + tag + ".png") });
    }
    if (!late && st.time >= 300) {
      await page.evaluate((bf) => window.__eeRts.focusWorld(bf.x, bf.y, 1.0), st.battleFocus);
      await sleep(200);
      await page.screenshot({ path: path.join(outDir, "after-late-" + tag + ".png") });
      late = true;
    }
    if (st.winner) break;
    await sleep(500);
  }
  await sleep(400);
  await page.screenshot({ path: path.join(outDir, "after-end-" + tag + ".png") });
  const whole = await page.evaluate(() => window.__eeRts.getFpsAll ? window.__eeRts.getFpsAll() : null);
  await page.close();
  return { resolution: tag, winner: st.winner, matchSeconds: st.time, matchMinutes: +(st.time / 60).toFixed(2), battleFps: peak, wholeMatchFps: whole, consoleErrors, failedRequests, finalState: st };
}
const out = {};
const only = process.argv[2] || "both";
try {
  if (only !== "800") out.r1080 = await run(1920, 1080);
  if (only !== "1080") out.r800 = await run(1280, 800);
} finally {
  await browser.close();
  server.close();
}
fs.writeFileSync(path.join(outDir, "proof-metrics.json"), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));

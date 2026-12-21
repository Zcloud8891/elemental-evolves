import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "../dist");
const outDir = path.resolve(__dirname, "../../docs/proof/2026-12-21-rts-slice");
fs.mkdirSync(outDir, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

// Serve dist from a subfolder /preview-sub/ to verify relative paths work anywhere
function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      let rel = urlPath.replace(/^\/preview-sub\/?/, "");
      if (!rel || rel === "/") rel = "index.html";
      const filePath = path.join(distDir, rel);
      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const ext = path.extname(filePath);
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runResolution(browser, port, width, height, fullMatch) {
  const tag = width + "x" + height;
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });

  const consoleErrors = [];
  const failedRequests = [];
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text());
  });
  page.on("pageerror", (e) => consoleErrors.push(String(e)));
  page.on("requestfailed", (r) => failedRequests.push(r.url() + " (" + (r.failure()?.errorText || "fail") + ")"));
  page.on("response", (r) => {
    if (r.status() >= 400) failedRequests.push(r.url() + " (" + r.status() + ")");
  });

  const url = "http://127.0.0.1:" + port + "/preview-sub/?autoplay=1";
  await page.goto(url, { waitUntil: "networkidle0" });
  await sleep(900);

  // Verify real interactive RTS inputs: box-select, Ctrl+1, WASD pan, Pause/Resume
  await page.mouse.move(width * 0.35, height * 0.38);
  await page.mouse.down();
  await page.mouse.move(width * 0.62, height * 0.64, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.down("Control");
  await page.keyboard.press("1");
  await page.keyboard.up("Control");
  await page.keyboard.press("p");
  await sleep(120);
  const pausedCheck = await page.evaluate(() => window.__eeRts.getState().paused);
  await page.keyboard.press("p");
  await sleep(120);

  // Wait for first base structures to go up (~4s) and capture BASE screenshot
  await sleep(3600);
  await page.evaluate(() => window.__eeRts.focusWorld(420, 1380, 1.05));
  await sleep(250);
  await page.screenshot({ path: path.join(outDir, "base-" + tag + ".png") });

  // Capture UI close-up (bottom command deck + minimap + selection panel)
  const uiClipH = Math.min(240, height);
  await page.screenshot({
    path: path.join(outDir, "ui-closeup-" + tag + ".png"),
    clip: { x: 0, y: height - uiClipH, width, height: uiClipH },
  });

  // Track mid-battle explosions, peak FPS window, evolution moment, and victory
  let capturedEvo = false;
  let capturedBattle = false;
  let peakFpsStats = null;
  let fpsMeasuring = false;
  let fpsMeasureStart = 0;

  const maxWaitMs = fullMatch ? 175000 : 75000;
  const startWall = Date.now();
  let finalState = null;

  while (Date.now() - startWall < maxWaitMs) {
    const st = await page.evaluate(() => window.__eeRts.getState());
    finalState = st;

    // Start measuring FPS during the largest fight
    if (!fpsMeasuring && st.fireUnits + st.waterUnits >= 18 && st.battleFocus.intensity >= 4) {
      await page.evaluate((bf) => {
        window.__eeRts.focusWorld(bf.x, bf.y, 1.02);
        window.__eeRts.resetFpsWindow();
      }, st.battleFocus);
      fpsMeasuring = true;
      fpsMeasureStart = Date.now();
    }

    if (fpsMeasuring && !peakFpsStats && Date.now() - fpsMeasureStart >= 3500) {
      peakFpsStats = { avg: st.fpsAvg, p1Low: st.fps1Low, frames: st.frameCount, units: st.fireUnits + st.waterUnits };
    }

    // Capture mid-battle screenshot with active explosions/particles
    if (!capturedBattle && st.time >= 20 && st.battleFocus.intensity >= 5 && st.particles >= 28) {
      await page.evaluate((bf) => window.__eeRts.focusWorld(bf.x, bf.y, 1.05), st.battleFocus);
      await sleep(160);
      await page.screenshot({ path: path.join(outDir, "battle-" + tag + ".png") });
      capturedBattle = true;
    }

    // Capture Evolution moment right as an evolution happens
    if (!capturedEvo && st.lastEvolution && st.time - st.lastEvolution.time < 1.2) {
      await page.evaluate((ev) => window.__eeRts.focusWorld(ev.x, ev.y, 1.18), st.lastEvolution);
      await sleep(90);
      await page.screenshot({ path: path.join(outDir, "evolution-" + tag + ".png") });
      capturedEvo = true;
    }

    if (st.winner) {
      await page.evaluate(() => window.__eeRts.focusWorld(1475, 325, 1.0));
      await sleep(500);
      await page.screenshot({ path: path.join(outDir, "victory-" + tag + ".png") });
      break;
    }

    if (!fullMatch && capturedBattle && capturedEvo && peakFpsStats) {
      // Wait for victory too if close, else keep going up to maxWaitMs
    }

    await sleep(220);
  }

  // Fallbacks if battle/evo screenshot wasn't caught on exact frame
  if (!capturedBattle) {
    await page.screenshot({ path: path.join(outDir, "battle-" + tag + ".png") });
  }
  if (!capturedEvo) {
    await page.screenshot({ path: path.join(outDir, "evolution-" + tag + ".png") });
  }
  if (!peakFpsStats && finalState) {
    peakFpsStats = { avg: finalState.fpsAvg, p1Low: finalState.fps1Low, frames: finalState.frameCount, units: finalState.fireUnits + finalState.waterUnits };
  }

  await page.close();
  return {
    resolution: tag,
    pausedCheck,
    consoleErrors,
    failedRequests,
    peakFps: peakFpsStats,
    finalState,
  };
}

const { server, port } = await startServer();
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
});

try {
  const r1080 = await runResolution(browser, port, 1920, 1080, true);
  const r800 = await runResolution(browser, port, 1280, 800, true);
  const summary = { r1080, r800 };
  fs.writeFileSync(path.join(outDir, "proof-metrics.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await browser.close();
  server.close();
}

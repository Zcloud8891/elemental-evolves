// Headless AI-vs-AI match runner. Bundles sim.ts with esbuild, stubs audio,
// runs N matches as fast as the CPU allows. Usage: node scripts/headless-sim.mjs [N] [maxMinutes]
import { build } from "esbuild";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const N = Number(process.argv[2] || 12);
const maxT = Number(process.argv[3] || 15) * 60;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ee-sim-"));
const stub = path.join(tmp, "audio-stub.ts");
fs.writeFileSync(stub, "export const sound = new Proxy({}, { get: () => () => {} });");
const outfile = path.join(tmp, "sim.mjs");
await build({
  entryPoints: [path.resolve("src/sim.ts")],
  bundle: true,
  format: "esm",
  outfile,
  plugins: [{ name: "stub-audio", setup(b) { b.onResolve({ filter: /^\.\/audio$/ }, () => ({ path: stub })); } }],
  logLevel: "error",
});
const { GameSim } = await import(outfile);

// Seeded RNG so a tuning run is repeatable.
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const rows = [];
for (let i = 0; i < N; i++) {
  Math.random = mulberry32(1000 + i * 7919);
  const sim = new GameSim(true);
  const dt = 1 / 30;
  let peak = 0;
  while (!sim.winner && sim.time < maxT) {
    sim.step(dt);
    peak = Math.max(peak, sim.units.length);
  }
  rows.push({ match: i + 1, winner: sim.winner || "none", seconds: Math.round(sim.time), minutes: +(sim.time / 60).toFixed(2), fireWall: Math.ceil(sim.walls.fire.hp), waterWall: Math.ceil(sim.walls.water.hp), fireTier: sim.factions.fire.tier, waterTier: sim.factions.water.tier, peakUnits: peak });
}
const done = rows.filter((r) => r.winner !== "none");
const fireWins = rows.filter((r) => r.winner === "fire").length;
const waterWins = rows.filter((r) => r.winner === "water").length;
const durs = done.map((r) => r.seconds).sort((a, b) => a - b);
const summary = {
  matches: N,
  finished: done.length,
  fireWins,
  waterWins,
  fireWinRatePct: done.length ? +((100 * fireWins) / done.length).toFixed(1) : null,
  durationSec: { min: durs[0] ?? null, median: durs[Math.floor(durs.length / 2)] ?? null, max: durs[durs.length - 1] ?? null, mean: durs.length ? Math.round(durs.reduce((a, b) => a + b, 0) / durs.length) : null },
  rows,
};
console.log(JSON.stringify(summary, null, 2));
fs.rmSync(tmp, { recursive: true, force: true });

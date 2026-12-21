// Optional browser boot diagnostic: npm install --no-save --package-lock=false @sparticuz/chromium puppeteer-core
// Start Vite (npm run dev), then run BOOT_STAGE=world|people|events|police|shaders|ready|loop|quick-core|quick-world|quick-player|play node tools/boot-stage-test.mjs.
// Each invocation starts a new browser process so its memory and result are independent.
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
const stage = process.env.BOOT_STAGE || 'play';
const stages = ['world', 'people', 'events', 'police', 'shaders', 'ready', 'loop', 'quick-core', 'quick-world', 'quick-player', 'play'];
if (!stages.includes(stage)) throw Error(`Unknown boot stage ${stage}`);
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), headless: true, protocolTimeout: 20000,
  args: [...chromium.args, '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
let page; let crashed = false; let error = null;
try {
  page = await browser.newPage(); await page.setViewport({ width: 640, height: 360 });
  page.on('error', (e) => { crashed = true; error = String(e); console.error('TAB CRASH', error); });
  page.on('pageerror', (e) => { error = String(e.stack || e); console.error('PAGE ERROR', error); });
  await page.evaluateOnNewDocument(() => localStorage.setItem('colombo.settings.v1', JSON.stringify({ quality: 'low', upscale: 'off', cpuWorkers: 0, leafMesh: false, dynamicRes: false })));
  const query = new URLSearchParams({ test: '', quick: 'play' });
  if (!process.env.BOOT_REAL) query.set('noreal', '');
  if (!process.env.BOOT_EVENTS) query.set('noev', '');
  if (stage !== 'play') query.set('bootStop', stage);
  if (process.env.BOOT_NO_RENDER) query.set('norender', '');
  await page.goto(`${process.env.BOOT_URL || 'http://127.0.0.1:5173/'}?${query}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  const start = Date.now(); let state = {};
  while (Date.now() - start < 75000 && !crashed && !error) {
    await new Promise((r) => setTimeout(r, 1200));
    try { state = await page.evaluate(() => ({ stop: window.__bootStopped, progress: window.__progress, mode: window.__game?.mode, lastError: String(window.__game?.lastError?.stack || ''), fatal: document.querySelector('.fatal')?.textContent?.slice(0, 500) })); }
    catch (e) { error = String(e); break; }
    console.log(stage, Math.round((Date.now() - start) / 1000), JSON.stringify(state));
    if (state.stop === stage || (stage === 'play' && state.mode === 'play') || state.fatal) break;
  }
  let ok = (stage === 'play' ? state.mode === 'play' : state.stop === stage) && !state.lastError && !state.fatal;
  if (ok && stage === 'play' && process.env.BOOT_NO_RENDER) {
    try { const sim = await page.evaluate(() => window.__game.stepSim(12, 0.05));
      ok = Number.isFinite(sim.x) && Number.isFinite(sim.z); console.log('SIMULATION', JSON.stringify(sim)); }
    catch (e) { ok = false; error = String(e); }
  }
  console.log('RESULT', stage, ok ? 'PASS' : 'FAIL', JSON.stringify(state), error || '');
  if (!ok) process.exitCode = 1;
} finally { await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]); }

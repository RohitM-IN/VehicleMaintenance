// Saves a picture of every screen to screens/.  node docs/design/build.mjs && node docs/design/shots.mjs
// Uses the installed Edge or Chrome, as scripts/verify-ui.mjs does. Needs internet once, for the Onest font.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const { screens } = JSON.parse(fs.readFileSync(path.join(here, 'screens.json'), 'utf8'));
const exe = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
if (!exe) throw new Error('Edge or Chrome not found');

const port = 20000 + Math.floor(Math.random() * 20000);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'shots-'));
const proc = spawn(exe, [`--remote-debugging-port=${port}`, '--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = `http://127.0.0.1:${port}/json`;
const only = process.argv.slice(2); // names from screens.json; none = all
const todo = screens.filter((s) => !only.length || only.includes(s.file));
const total = todo.length;
let failed = 0;

async function openTab() {
  const tab = await (await fetch(`${base}/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map();
  const t = { errors: [], close: () => ws.close() };
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.method === 'Runtime.exceptionThrown') t.errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    pending.get(d.id)?.(d.result ?? {});
    pending.delete(d.id);
  };
  t.send = (method, params = {}) => new Promise((resolve, reject) => {
    const n = ++id;
    const timer = setTimeout(() => reject(new Error(`${method} did not answer in 10 s`)), 10000);
    pending.set(n, (r) => { clearTimeout(timer); resolve(r); });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  await t.send('Runtime.enable');
  await t.send('Page.enable');
  return t;
}

async function shoot(t, s) {
  t.errors.length = 0;
  await t.send('Emulation.setDeviceMetricsOverride', { width: s.w, height: s.h, deviceScaleFactor: 1, mobile: false });
  await t.send('Page.navigate', { url: pathToFileURL(path.join(here, 'out', 'project', `${s.file}.dc.html`)).href });
  await sleep(1600); // entrance animations and the font
  const { result } = await t.send('Runtime.evaluate', { expression: `document.fonts.ready.then(() => document.body.innerText.trim().length + '|' + document.fonts.check('16px Onest') + '|' + /\\{\\{|undefined|NaN/.test(document.body.innerText))`, awaitPromise: true, returnByValue: true });
  const [length, font, junk] = String(result?.value).split('|');
  if (t.errors.length || !(length > 0) || font !== 'true' || junk === 'true') throw new Error([`text ${length}, font ${font}, stray placeholders ${junk}`, ...t.errors].join('\n'));
  const { data } = await t.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(here, 'screens', `${s.file}.png`), Buffer.from(data, 'base64'));
}

/** Takes screens off the list until it is empty. A screen that fails gets reported and the tab is replaced. */
async function worker() {
  let t = await openTab();
  for (let s; (s = todo.shift()); ) {
    try {
      await shoot(t, s);
    } catch (e) {
      failed++;
      console.log(`${s.file}: ${e.message}`);
      t.close();
      t = await openTab();
    }
  }
  t.close();
}

try {
  for (let i = 0; i < 60; i++) {
    if (await fetch(base).then((r) => r.ok, () => false)) break;
    await sleep(200);
  }
  fs.mkdirSync(path.join(here, 'screens'), { recursive: true });
  await Promise.all(Array.from({ length: 4 }, worker));
} finally {
  proc.kill();
}
console.log(failed ? `${failed} of ${total} screens have problems` : `${total} pictures saved`);
process.exit(failed ? 1 : 0);

// Drives this repo's release build. Needs Node 22+ (global fetch and WebSocket), nothing else.
//   node vs.mjs start                    start muted, with the page debugging port open
//   node vs.mjs pages                    list the loaded pages
//   node vs.mjs js   <page> <code|file>  evaluate in the page whose address contains <page>
//   node vs.mjs shot <page> <out.png>    picture of that page
//   node vs.mjs stop                     close only the copy that "start" opened
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '../../..');
const EXE = path.join(REPO, 'src-tauri/target/release', process.platform === 'win32' ? 'vibescroll.exe' : 'vibescroll');
const PORT = /DEFAULT_PORT: u16 = (\d+)/.exec(fs.readFileSync(path.join(REPO, 'src-tauri/src/config.rs'), 'utf8'))[1];
const PID_FILE = path.join(os.tmpdir(), `vibescroll-verify-${PORT}.pid`);
const DEBUG = 'http://127.0.0.1:9333/json';
const [, , cmd, part, arg] = process.argv;

const fail = (msg) => { console.error(msg); process.exit(1); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (url) => fetch(url, { signal: AbortSignal.timeout(2000) }).then((r) => r.json()).catch(() => null);
const pages = async () => ((await get(DEBUG)) ?? fail('debug port closed: run "start" first')).filter((p) => p.type === 'page');

async function cdp(method, params) {
  if (!part || !arg) fail(`usage: node vs.mjs ${cmd} <page> <${cmd === 'js' ? 'code|file' : 'out.png'}>`);
  const all = await pages();
  const page = all.find((p) => p.url.includes(part)) ?? fail(`no page matches "${part}":\n${all.map((p) => p.url).join('\n')}`);
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  const timer = setTimeout(() => fail('no answer in 20 s'), 20000);
  ws.send(JSON.stringify({ id: 1, method, params }));
  const reply = await new Promise((r) => { ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) r(d); }; });
  clearTimeout(timer);
  ws.close();
  if (reply.error) fail(reply.error.message);
  return reply.result;
}

if (cmd === 'start') {
  if (!fs.existsSync(EXE)) fail('no release build: run "make build" first');
  if (await get(`http://127.0.0.1:${PORT}/status`)) fail(`a copy already answers on ${PORT}; close it first, it has no debug port`);
  if (await get(DEBUG)) fail('port 9333 is already in use');
  const child = spawn(EXE, [], {
    detached: true, stdio: 'ignore',
    env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9333 --mute-audio' },
  });
  child.unref();
  fs.writeFileSync(PID_FILE, String(child.pid));
  for (let i = 0; i < 30; i++) {
    await sleep(1000);
    const status = await get(`http://127.0.0.1:${PORT}/status`);
    if (status && await get(DEBUG)) { console.log(JSON.stringify(status, null, 1)); process.exit(0); }
  }
  fail('started, but no answer in 30 s: run "stop"');
} else if (cmd === 'pages') {
  for (const p of await pages()) console.log(p.url);
} else if (cmd === 'js') {
  const expression = fs.existsSync(arg ?? '') ? fs.readFileSync(arg, 'utf8') : arg;
  const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) fail(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  console.log(JSON.stringify(r.result.value ?? r.result, null, 1));
} else if (cmd === 'shot') {
  const r = await cdp('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(arg, Buffer.from(r.data, 'base64'));
  console.log(path.resolve(arg));
} else if (cmd === 'stop') {
  if (!fs.existsSync(PID_FILE)) fail('nothing to stop: "start" left no process id');
  const pid = Number(fs.readFileSync(PID_FILE, 'utf8'));
  // the id may belong to another program by now, so only stop while our own debug port answers
  if (await get(DEBUG)) process.kill(pid);
  fs.unlinkSync(PID_FILE);
  for (let i = 0; i < 10 && await get(DEBUG); i++) await sleep(500);
  if (await get(DEBUG)) fail('debug port 9333 is still open');
  console.log('closed');
} else fail('commands: start | pages | js | shot | stop');

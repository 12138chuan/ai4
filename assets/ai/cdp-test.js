const fs = require('fs');
const http = require('http');

function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

(async () => {
  let targets;
  for (let i = 0; i < 40; i++) {
    try { targets = await getJson('http://127.0.0.1:9224/json'); break; } catch { await sleep(500); }
  }
  if (!targets) throw new Error('no CDP');
  const target = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  function send(method, params = {}) {
    return new Promise((resolve) => {
      const mid = ++id;
      pending.set(mid, resolve);
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
  }
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url: 'http://127.0.0.1:8765/assets/ai/test.html' });
  let title = '';
  for (let i = 0; i < 240; i++) {
    await sleep(500);
    const r = await send('Runtime.evaluate', { expression: 'document.title', returnByValue: true });
    title = r.result?.result?.value || '';
    if (title === 'DONE' || title === 'ERROR') break;
  }
  const log = await send('Runtime.evaluate', { expression: 'document.getElementById("log").textContent', returnByValue: true });
  console.log('TITLE', title);
  console.log(log.result?.result?.value);
  if (title === 'DONE') {
    const data = await send('Runtime.evaluate', { expression: 'document.getElementById("out").toDataURL("image/png")', returnByValue: true });
    const url = data.result?.result?.value || '';
    fs.writeFileSync('out.png', Buffer.from(url.split(',')[1], 'base64'));
    console.log('saved', fs.statSync('out.png').size);
  }
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('page.png', Buffer.from(shot.result.data, 'base64'));
  ws.close();
})().catch((e) => { console.error(e); process.exit(1); });


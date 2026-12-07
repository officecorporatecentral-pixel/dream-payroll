/**
 * Local stand-in for the Apps Script relay. It stores nothing on Drive and
 * sends no email. Upload is idempotent by folder + file name.
 *
 *   PORT=8799 RELAY_SECRET=test-relay-secret MOCK_QUOTA=100000 node scripts/mock-relay.js
 */
import http from 'node:http';

const secret = process.env.RELAY_SECRET || 'test-relay-secret';
const port = Number(process.env.PORT || 8799);
let quota = Number(process.env.MOCK_QUOTA || 100000);
const files = new Map();
const folders = new Map();
const stats = { uploads: 0, uploadHits: 0, emails: 0, folders: 0 };

function safeEqual(a, b) {
  const aa = String(a);
  const bb = String(b);
  let d = aa.length ^ bb.length;
  const n = Math.max(aa.length, bb.length);
  for (let i = 0; i < n; i++) d |= (aa.charCodeAt(i) || 0) ^ (bb.charCodeAt(i) || 0);
  return d === 0;
}

function handle(body) {
  if (!safeEqual(body.secret || '', secret)) return { status: 401, body: { ok: false, error: 'unauthorized' } };
  if (body.action === 'ping') return { status: 200, body: { ok: true, quota, stats } };
  if (body.action === 'ensureFolder') {
    const path = String(body.folderPath || '');
    if (!path) return { status: 400, body: { ok: false, error: 'folderPath is required' } };
    if (!folders.has(path)) {
      folders.set(path, 'folder_' + folders.size);
      stats.folders++;
    }
    return { status: 200, body: { ok: true, folderId: folders.get(path), folderPath: path } };
  }
  if (body.action === 'upload') {
    const results = (body.items || []).map((item) => {
      const key = String(item.folderId || item.folderPath || '') + '/' + String(item.name || '');
      if (!item.name || !item.base64) return { name: item.name || '', error: 'name and base64 are required' };
      if (files.has(key)) {
        stats.uploadHits++;
        return { name: item.name, fileId: files.get(key), existed: true };
      }
      const id = 'mock_' + files.size;
      files.set(key, id);
      stats.uploads++;
      return { name: item.name, fileId: id, existed: false };
    });
    return { status: 200, body: { ok: true, results, stats } };
  }
  if (body.action === 'sendFromDrive' || body.action === 'email') {
    const results = [];
    for (const item of body.items || []) {
      if (quota <= 0) {
        results.push({ ok: false, deferred: true, error: 'quota' });
        continue;
      }
      if (!item.to) {
        results.push({ ok: false, error: 'missing recipient' });
        continue;
      }
      quota--;
      stats.emails++;
      results.push({ ok: true });
    }
    return { status: 200, body: { ok: true, results, quota, stats } };
  }
  return { status: 400, body: { ok: false, error: 'unknown action' } };
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/stats') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(stats));
    return;
  }
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    let body = {};
    try { body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); }
    catch { res.writeHead(400, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: false, error: 'json' })); return; }
    const out = handle(body);
    res.writeHead(out.status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(out.body));
  });
});

server.listen(port, '127.0.0.1', () => {
  console.log('mock relay on http://127.0.0.1:' + port);
});

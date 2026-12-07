/**
 * Create N synthetic employees through a running Worker.
 *
 *   WORKER_URL=http://127.0.0.1:8787 ADMIN_PASSWORD=... node scripts/synthetic.js 100
 */
const base = String(process.env.WORKER_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');
const password = process.env.ADMIN_PASSWORD;
const n = Number(process.argv[2] || process.env.N || 0);
if (!password || !n) {
  console.error('Usage: ADMIN_PASSWORD=... node scripts/synthetic.js <N>');
  process.exit(1);
}

async function main() {
  const login = await fetch(base + '/api/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password }),
  });
  if (!login.ok) throw new Error('Login failed ' + login.status);
  const cookie = (login.headers.getSetCookie?.() || [login.headers.get('set-cookie') || ''])
    .map((c) => c.split(';')[0]).join('; ');
  let left = n;
  let made = 0;
  while (left > 0) {
    const take = Math.min(25, left);
    const res = await fetch(base + '/api/employees/synthetic', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ count: take }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'synthetic failed');
    made += data.inserted;
    left -= data.inserted;
    console.log('Added ' + made + ' / ' + n);
  }
  console.log('Done. ' + made + ' synthetic employees.');
}

main().catch((err) => { console.error(err); process.exit(1); });

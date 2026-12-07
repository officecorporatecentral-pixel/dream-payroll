import { handle } from './app.js';
import { page } from './ui.js';
import { resumePipelines } from './pipeline.js';
import { WRITE_LIMIT_MESSAGE, isD1WriteLimit } from '../../engine/d1budget.js';

function errorBody(err) {
  if (isD1WriteLimit(err)) return { status: 503, message: WRITE_LIMIT_MESSAGE };
  const status = err.status || 500;
  const message = status === 500 ? 'Something went wrong.' : err.message;
  return { status, message };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      return new Response(page(), {
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
        },
      });
    }
    if (request.method === 'GET' && url.pathname === '/favicon.ico') {
      return new Response(null, { status: 204 });
    }
    try {
      return await handle(request, env, ctx);
    } catch (err) {
      const mapped = errorBody(err);
      const body = { ok: false, message: mapped.message };
      if (err.extra) Object.assign(body, err.extra);
      if (mapped.status === 500) console.error(err.stack || err.message);
      return Response.json(body, { status: mapped.status });
    }
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(resumePipelines(env, ctx).catch((err) => {
      if (!isD1WriteLimit(err)) console.error(err && err.stack || err);
    }));
  },
};

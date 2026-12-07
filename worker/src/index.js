import { handle } from './app.js';
import { page } from './ui.js';
import { resumePipelines } from './pipeline.js';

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
      const status = err.status || 500;
      const body = { ok: false, message: status === 500 ? 'Something went wrong.' : err.message };
      if (err.extra) Object.assign(body, err.extra);
      if (status === 500) console.error(err.stack || err.message);
      return Response.json(body, { status });
    }
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(resumePipelines(env, ctx));
  },
};

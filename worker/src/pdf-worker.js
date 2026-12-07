/**
 * Separate Worker so pdf-lib is not parsed on every admin request.
 * Each invocation renders one slip and has its own 10 ms CPU budget.
 */
import { renderPayslipPdf, warmPayslipRenderer } from '../../pdf/slip.js';

export default {
  async fetch(request) {
    if (request.method !== 'POST') return new Response('POST a slip JSON body.', { status: 405 });
    await warmPayslipRenderer();
    const started = Date.now();
    let slip;
    try {
      slip = await request.json();
    } catch {
      return new Response('Invalid JSON', { status: 400 });
    }
    const bytes = await renderPayslipPdf(slip);
    return new Response(bytes, {
      headers: {
        'content-type': 'application/pdf',
        'x-render-ms': String(Date.now() - started),
      },
    });
  },
};

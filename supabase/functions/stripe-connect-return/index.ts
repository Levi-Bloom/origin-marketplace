// Stripe sends sellers here after onboarding. Hand them back to the app.
// Deployed without JWT verification (see config.jsonc): it's a public landing page.
import { env } from '../_shared/http.ts';

Deno.serve((req) => {
  const scheme = env('APP_SCHEME', 'origin');
  const refresh = new URL(req.url).searchParams.has('refresh');
  const target = `${scheme}://account/payouts${refresh ? '?refresh=1' : ''}`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Back to Origin Marketplace</title><meta http-equiv="refresh" content="0;url=${target}">
<style>body{font-family:system-ui,sans-serif;margin:0;display:grid;place-items:center;min-height:100vh;background:#F5F6F2;color:#1A1D1A}
a{display:inline-block;margin-top:16px;padding:14px 22px;border-radius:14px;background:#2F5D3A;color:#fff;text-decoration:none;font-weight:700}</style></head>
<body><main style="text-align:center;padding:24px"><h1 style="font-size:22px">${refresh ? 'Let’s try that again' : 'Payout details saved'}</h1>
<p>Return to Origin Marketplace to continue.</p><a href="${target}">Open the app</a></main></body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
});

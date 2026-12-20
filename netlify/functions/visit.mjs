// Relays one visit count to PostHog: { page, device } and nothing else.
// Sent by /assets/visit.js on the pages our shared links open. Step 1 of
// the web plan in the app repo (docs/DESKTOP_SPEC.md).
//
// What it never sends: the visitor's IP address (PostHog only sees this
// function's server), a cookie or ID (every event shares one fixed
// distinct_id, and no person profile is made), or a location (geoip off).
// Only the production deploy counts, so previews and tests don't.

const POSTHOG_KEY = 'phc_vosbejYU5JDXYqvyuLsBTmik6a7dbmf68GbiTAXdcjQe'; // public project key, the same one the app ships
const POSTHOG_CAPTURE = 'https://us.i.posthog.com/i/v0/e/';

export const PAGES = ['home', 'code', 'join', 'invite', 'receipt', 'daily-deal', 'daily', 'daily-invite'];
export const DEVICES = ['computer', 'phone', 'tablet'];

/** The event to send for a request body, or null if it isn't one of ours. */
export function visitEvent(body, now = new Date()) {
  if (!body || typeof body !== 'object') return null;
  const { page, device } = body;
  if (!PAGES.includes(page) || !DEVICES.includes(device)) return null;
  return {
    api_key: POSTHOG_KEY,
    event: 'site_visit',
    distinct_id: 'mahjongalley-site',
    timestamp: now.toISOString(),
    properties: {
      page,
      device,
      $process_person_profile: false,
      $geoip_disable: true,
      $lib: 'site-visit-relay',
    },
  };
}

export default async (req, context) => {
  const ok = () => new Response(null, { status: 204 });
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  // Same-site pages only. A browser sets this header itself; it keeps
  // drive-by posts from other sites out of the count.
  const site = req.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return ok();
  let body = null;
  try { body = JSON.parse(await req.text()); } catch { return ok(); }
  const event = visitEvent(body);
  if (!event) return ok();
  const deployContext = context?.deploy?.context ?? process.env.CONTEXT;
  if (deployContext !== 'production') return ok();
  try {
    await fetch(POSTHOG_CAPTURE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(event) });
  } catch { /* a lost count is fine; a failed page is not */ }
  return ok();
};

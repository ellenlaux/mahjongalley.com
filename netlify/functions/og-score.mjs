/**
 * og-score — the picture of a shared arcade score (/og/score/<game>.png?…, a
 * _redirects rewrite; the query is the link's own). Square for a link's
 * preview; `shape=tall` is 9:16 for Instagram and TikTok; `shape=page` is the
 * one on the page itself. A link it can't read → the static brand card.
 */

import { Resvg } from '@resvg/resvg-js';
import { fetchPeek } from './peeks.mjs';
import { parseScore, scoreSvg, SHAPES } from './score.mjs';

export default async (req) => {
  const url = new URL(req.url);
  const fallback = () => Response.redirect(new URL('/assets/og-card.png', url.origin), 302);
  const s = parseScore(url);
  if (!s) return fallback();
  const asked = url.searchParams.get('shape') ?? '';
  const shape = Object.hasOwn(SHAPES, asked) ? asked : 'square';
  try {
    const peek = s.code ? await fetchPeek('invite', s.code).catch(() => null) : null;
    const png = new Resvg(scoreSvg(s, peek?.displayName ?? null, shape)).render().asPng();
    return new Response(png, {
      status: 200,
      headers: {
        'content-type': 'image/png',
        'cache-control': 'public, max-age=86400',
        // Shared by every edge node, as og-receipt's is: the app's warm-up
        // pays for the first drawing and the preview finds it ready.
        'netlify-cdn-cache-control': 'public, max-age=86400, durable',
        'netlify-vary': 'query',
      },
    });
  } catch {
    return fallback();
  }
};

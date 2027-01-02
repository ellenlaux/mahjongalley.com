/**
 * score-preview — serves /score/<game>?… (a _redirects rewrite): the page a
 * shared arcade score opens on the web. Its picture, and a button that opens
 * the app, or the App Store when nothing answers. A link it can't read goes to
 * the home page.
 */

import { fetchPeek } from './peeks.mjs';
import { GAME, OLD_GAME, parseScore, scoreCopy, signOf } from './score.mjs';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const STORE = 'https://apps.apple.com/app/apple-store/id6769199909?pt=128903811&amp;ct=score&amp;mt=8';
const PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="apple-itunes-app" content="app-id=6769199909" />
  <meta name="theme-color" content="#000000" />
  <title>{{TITLE}}</title>
  <meta name="description" content="{{DESCRIPTION}}" />
  <meta property="og:title" content="{{TITLE}}" />
  <meta property="og:description" content="{{DESCRIPTION}}" />
  <meta property="og:image" content="{{IMAGE}}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="1200" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Mahjong Alley" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{{TITLE}}" />
  <meta name="twitter:description" content="{{DESCRIPTION}}" />
  <meta name="twitter:image" content="{{IMAGE}}" />
  <link rel="icon" type="image/png" sizes="32x32" href="/assets/favicon-32.png" />
  <link rel="icon" type="image/png" sizes="180x180" href="/assets/favicon-180.png" />
  <link rel="apple-touch-icon" href="/assets/favicon-180.png" />
  <style>
    @font-face { font-family: 'Inter'; src: url('/assets/fonts/Inter-SemiBold.ttf') format('truetype'); font-weight: 600; font-display: swap; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: #000; color: #F6F2EA; font: 600 16px/1.4 'Inter', -apple-system, sans-serif; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px 16px; }
    main { width: 100%; max-width: 480px; text-align: center; }
    img { display: block; width: 100%; height: auto; aspect-ratio: 1; }
    .go { display: block; margin: 12px 8% 0; padding: 18px 12px; background: #536AFA; color: #fff; font-size: 18px; text-decoration: none; overflow-wrap: anywhere; }
    .go:focus-visible { outline: 3px solid #F6F2EA; outline-offset: 3px; }
    footer { margin-top: 28px; font-size: 13px; }
    footer a { display: inline-block; padding: 12px 8px; color: #B4B0A6; text-decoration: none; }
  </style>
</head>
<body>
  <main>
    <h1><img src="{{IMAGE}}" width="1200" height="1200" alt="{{TITLE}}. {{SIGN}} {{DESCRIPTION}}" /></h1>
    <a class="go" id="play" data-scheme="{{SCHEME}}" href="${STORE}">{{BUTTON}}</a>
    <footer><a href="/">Mahjong Alley</a><a href="/support/">Support</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a></footer>
  </main>
  <script>
    // Try the app; if this page is still on screen a moment later, nothing
    // answered and the App Store is where this person needs to go.
    var play = document.getElementById('play');
    play.addEventListener('click', function (e) {
      e.preventDefault();
      var started = Date.now();
      location.href = play.dataset.scheme;
      setTimeout(function () {
        if (document.hidden || Date.now() - started > 2500) return;
        location.href = play.href;
      }, 1200);
    });
  </script>
</body>
</html>
`;

export default async (req) => {
  const url = new URL(req.url);
  const s = parseScore(url);
  if (!s) return Response.redirect(new URL('/', url.origin), 302);
  // A link from before the game's new name goes to the same score under it.
  if (url.pathname.includes(`/${OLD_GAME}`)) return Response.redirect(`${url.origin}/score/${GAME}${url.search}`, 301);
  const peek = s.code ? await fetchPeek('invite', s.code).catch(() => null) : null;
  const name = peek?.displayName ?? null;
  const { title, description } = scoreCopy(s, name);
  const q = new URLSearchParams(url.search);
  q.delete('shape');
  const image = `${url.origin}/og/score/${GAME}.png?${q}`;
  const fill = {
    TITLE: title,
    DESCRIPTION: description,
    SIGN: signOf(s).join(' '),
    IMAGE: image,
    // The app opens on the friend ceremony when the sender's code is here.
    // Once everyone has the game, a link with no code can open it
    // (mahjong://joker-blaster).
    SCHEME: s.code ? `mahjong://invite/${s.code}` : 'mahjong://',
    BUTTON: s.code && name ? `Play with ${name}` : 'Get Mahjong Alley',
  };
  // A function, so a `$` in a name is only ever a `$`.
  const html = PAGE.replace(/\{\{([A-Z]+)\}\}/g, (whole, key) => (Object.hasOwn(fill, key) ? esc(fill[key]) : whole));
  return new Response(html, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=300',
      'netlify-cdn-cache-control': 'public, max-age=300, durable',
      'netlify-vary': 'query',
    },
  });
};

/**
 * group-preview — serves /g/<address> (a _redirects rewrite): what a
 * group's link opens on the web. The same card the message showed, then Get
 * the app. Three answers:
 *   200  the group (what may be said is group.mjs's and the database's)
 *   404  "This link doesn't open a group anymore": never one, retired,
 *        deleted, or Groups isn't open to every player yet
 *   503  the database didn't answer, so nothing is claimed about the link
 *
 * NO "OPEN IN THE APP" YET, and no Smart App Banner, and /g/* is not in
 * .well-known/apple-app-site-association. An app without Groups shows an
 * error for this link, so all three wait until every version we serve has
 * it (the app's docs/GROUPS_SPEC.md, "What the website needs"). Then the
 * button's address is mahjong://group/g/<address>, with ?by=<code> for a
 * public group; the banner is the other pages' apple-itunes-app tag.
 *
 * The group's name is text a player wrote: everything filled in is escaped.
 * The page isn't indexed: a group's link is for the people it was sent to.
 */

import { badgeFile, groupLines, parseGroupLink } from './group.mjs';
import { fetchGroup } from './peeks.mjs';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const STORE = 'https://apps.apple.com/app/apple-store/id6769199909?pt=128903811&amp;ct=link-group&amp;mt=8';

const page = ({ title, description, image, body }) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex" />
  <meta name="theme-color" content="#FBE5AC" />
  <title>${title}</title>
  <meta name="description" content="${description}" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${description}" />
  <meta property="og:image" content="${image}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Mahjong Alley" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${title}" />
  <meta name="twitter:description" content="${description}" />
  <meta name="twitter:image" content="${image}" />
  <link rel="icon" type="image/png" sizes="32x32" href="/assets/favicon-32.png" />
  <link rel="icon" type="image/png" sizes="180x180" href="/assets/favicon-180.png" />
  <link rel="apple-touch-icon" href="/assets/favicon-180.png" />
  <style>
    @font-face { font-family: 'Inter'; src: url('/assets/fonts/Inter-Regular.ttf') format('truetype'); font-weight: 400; font-display: swap; }
    @font-face { font-family: 'Inter'; src: url('/assets/fonts/Inter-SemiBold.ttf') format('truetype'); font-weight: 600; font-display: swap; }
    @font-face { font-family: 'Inter'; src: url('/assets/fonts/Inter-Bold.ttf') format('truetype'); font-weight: 700; font-display: swap; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: #FBE5AC; color: #1A1A2E; font: 400 17px/1.45 'Inter', -apple-system, sans-serif; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
    main { width: 100%; max-width: 420px; text-align: center; }
    .badge { display: block; width: 126px; height: 162px; margin: 0 auto; }
    h1 { font-size: 32px; font-weight: 700; line-height: 1.15; letter-spacing: -0.5px; margin-top: 24px; overflow-wrap: anywhere; text-wrap: balance; }
    .kind { margin-top: 10px; }
    .about { margin-top: 20px; text-wrap: balance; }
    .btn { display: block; margin-top: 24px; padding: 16px; border-radius: 999px; background: #1A1A2E; color: #F8F3E9; font-size: 16px; font-weight: 700; text-decoration: none; }
    .btn:focus-visible, footer a:focus-visible { outline: 3px solid #536AFA; outline-offset: 3px; }
    .hint { margin-top: 20px; font-size: 15px; text-wrap: balance; }
    footer { margin-top: 24px; font-size: 13px; font-weight: 600; }
    footer a { display: inline-block; padding: 12px 8px; color: #1A1A2E; text-decoration: none; }
  </style>
</head>
<body>
  <main>
${body}
    <footer><a href="/">Mahjong Alley</a><a href="/support/">Support</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a></footer>
  </main>
</body>
</html>
`;

const PLAIN_CARD = 'https://mahjongalley.com/assets/og-card.png?v=2';
const getApp = `    <a class="btn" href="${STORE}">Get the app</a>`;

const plainPage = (heading, line) =>
  page({
    title: 'Mahjong Alley',
    description: 'Let&#39;s mahj.',
    image: PLAIN_CARD,
    body: `    <h1>${heading}</h1>
    <p class="kind">${line}</p>
${getApp}`,
  });

function groupPage(group, url, address, by) {
  const { title, kind, from } = groupLines(group);
  // The card is asked for by sender only when the sender may be named.
  const image = `${url.origin}/og/g/${address}.png${from && by ? `?by=${by}` : ''}`;
  return page({
    title: esc(`${title} · Mahjong Alley`),
    description: esc(kind ? (from ? `${kind}. ${from}.` : `${kind}.`) : 'A private group on Mahjong Alley.'),
    image: esc(image),
    body: `    <img class="badge" src="/assets/tiles/${badgeFile(group.badge)}.svg" width="105" height="135" alt="" />
    <h1 dir="auto">${esc(title)}</h1>${kind ? `
    <p class="kind">${esc(kind)}${from ? `<br />${esc(from)}` : ''}</p>` : ''}
    <p class="about">A group on Mahjong Alley plays the daily mahjong games and sees who’s ahead.</p>
${getApp}
    <p class="hint">Once you have the app, sign in and choose a handle. Then send it to whoever shared this link, so they can invite you.</p>`,
  });
}

export default async (req) => {
  const url = new URL(req.url);
  const answer = (status, html, cache) =>
    new Response(html, {
      status,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': cache, 'x-robots-tag': 'noindex' },
    });

  const { address, by } = parseGroupLink(url);
  const { group, down } = address ? await fetchGroup(address, by) : { group: null, down: false };
  if (group) return answer(200, groupPage(group, url, address, by), 'public, max-age=60');
  if (down) return answer(503, plainPage('This group can’t be shown right now', 'Try the link again in a minute.'), 'no-store');
  return answer(404, plainPage('This link doesn’t open a group anymore', 'Ask whoever sent it for a new one.'), 'public, max-age=60');
};

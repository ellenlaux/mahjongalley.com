/**
 * og-group — the preview card for a group's link (/og/g/<address>.png, a
 * _redirects rewrite). The group's badge tile large, and what group.mjs
 * says may be said: a public group's name and lines, or "Private group".
 * Data comes only from the peek, never from the link's text, so nobody can
 * mint a card with words of their own. A link that opens nothing, or any
 * failure → the brand card.
 */

import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { INTER_BOLD_B64, INTER_REGULAR_B64, INTER_SEMIBOLD_B64 } from './og-assets.mjs';
import { TILE_SVG_B64 } from './og-group-assets.mjs';
import { badgeFile, groupLines, parseGroupLink } from './group.mjs';
import { fetchGroup } from './peeks.mjs';

// The friend and table cards' size and colours (og-render.mjs).
const W = 1200;
const H = 630;
const GOLD = '#FBE5AC';
const NAVY = '#1A1A2E';

const fontBuf = (b64) => Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)).buffer;
const FONTS = [
  { name: 'Inter', data: fontBuf(INTER_BOLD_B64), weight: 700, style: 'normal' },
  { name: 'Inter', data: fontBuf(INTER_SEMIBOLD_B64), weight: 600, style: 'normal' },
  { name: 'Inter', data: fontBuf(INTER_REGULAR_B64), weight: 400, style: 'normal' },
];
const el = (type, style, children) => ({ type, props: { style, ...(children !== undefined ? { children } : {}) } });

const UNDRAWN = /[^\u0020-\u007E\u00A0-\u024F\u0300-\u036F\u0370-\u03FF\u0400-\u04FF\u1E00-\u1EFF\u2010-\u2027\u2030-\u205E\u20A0-\u20BF]/gu;

/** A name as Inter can draw it: emoji come out, since the font would print
 *  empty boxes. '' when that would leave a different name: one with letters
 *  Inter doesn't have ("麻雀 & Tea" is not "& Tea"), or nothing but marks.
 *  The page and the app show every name whole. */
export function drawable(name) {
  if ((name.match(UNDRAWN) ?? []).some((ch) => /\p{L}/u.test(ch))) return '';
  const left = name.replace(UNDRAWN, '').replace(/\s+/g, ' ').trim();
  return /[\p{L}\p{N}]/u.test(left) ? left : '';
}

const nameSize = (name) => (name.length > 22 ? 56 : name.length > 12 ? 66 : 80);

/** Render a group's card to PNG bytes. Throws on failure. */
export async function renderGroupCardPng(group) {
  const { title, kind, from } = groupLines(group);
  const name = drawable(title) || 'A mahjong group';
  const quiet = (text, marginTop) => el('div', { fontSize: 36, fontWeight: 400, lineHeight: 1.25, marginTop, display: 'flex' }, text);
  const tree = el(
    'div',
    { width: W, height: H, display: 'flex', alignItems: 'center', backgroundColor: GOLD, fontFamily: 'Inter', color: NAVY },
    [
      {
        type: 'img',
        props: {
          src: `data:image/svg+xml;base64,${TILE_SVG_B64[badgeFile(group.badge)]}`,
          width: 336,
          height: 432,
          style: { marginLeft: 96, flexShrink: 0 },
        },
      },
      el('div', { display: 'flex', flexDirection: 'column', width: 620, marginLeft: 76 }, [
        el(
          'div',
          {
            fontSize: nameSize(name),
            fontWeight: 700,
            lineHeight: 1.1,
            letterSpacing: -1,
            // The longest name, 30 characters with no space, is three lines.
            wordBreak: 'break-word',
            display: 'flex',
          },
          name,
        ),
        ...(kind ? [quiet(kind, 24)] : []),
        ...(from ? [quiet(from, 4)] : []),
        el('div', { fontSize: 36, fontWeight: 600, lineHeight: 1.25, marginTop: 40, display: 'flex' }, 'Mahjong Alley'),
      ]),
    ],
  );
  const svg = await satori(tree, { width: W, height: H, fonts: FONTS });
  return new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
}

export default async (req) => {
  const url = new URL(req.url);
  const fallback = () => Response.redirect(new URL('/assets/og-card.png', url.origin), 302);
  const { address, by } = parseGroupLink(url);
  if (!address) return fallback();
  try {
    const { group } = await fetchGroup(address, by);
    if (!group) return fallback();
    return new Response(await renderGroupCardPng(group), {
      status: 200,
      headers: {
        'content-type': 'image/png',
        // Five minutes, as the table's card: a group can be renamed, go
        // private or be deleted. One copy per sender, whatever else a
        // link carries.
        'cache-control': 'public, max-age=300',
        'netlify-cdn-cache-control': 'public, max-age=300, durable',
        'netlify-vary': 'query=by',
      },
    });
  } catch {
    return fallback();
  }
};

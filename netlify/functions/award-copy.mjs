/**
 * A shared Deck the Halls Award's words off the award itself: its link's
 * preview and its page. The name is the sender's, looked up by invite code;
 * without one the page says what was collected and leaves the who out.
 */

import { fetchPeek } from './peeks.mjs';
import { AWARD_NAME, awardCount, hasFullSet, parseAwardLink } from './award-scene.mjs';

/** What a cached answer depends on; anything else in a URL is ignored. */
export const AWARD_VARY = 'query=k|t|p|f|w|i|n|shape';

/** The award a URL carries, with its player's name, or null. Throws when the
 *  name couldn't be asked for: an award made out to nobody must not be kept
 *  and sent as theirs. */
export async function readAward(url) {
  const shared = parseAwardLink(url.pathname, (k) => url.searchParams.get(k));
  if (!shared) return null;
  const peek = shared.code ? await fetchPeek('invite', shared.code, { strict: true }) : null;
  // The @name the app puts on the award; never the longer display name.
  return { shared, name: peek?.handle ?? peek?.displayName ?? null };
}

export function awardCopy({ shared, name }) {
  const what = hasFullSet(shared.award) ? 'the full set of holiday trinkets' : `${awardCount(shared.award)}`;
  return {
    title: name ? `${name}’s ${AWARD_NAME}` : AWARD_NAME,
    description: `For collecting ${what} in Mahjong Alley.`,
  };
}

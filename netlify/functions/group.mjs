/**
 * group — what a group's link says on the web, shared by the page
 * (group-preview) and its card (og-group).
 *
 * A group's link is /g/<address>, with ?by=<invite code> when a member of a
 * PUBLIC group sent it. The two are all that is read, and neither is ever
 * printed: everything shown comes from the database's `peek_group` (app
 * migration 0174), which decides what the world may know:
 *   public   name, badge, how many members, and who sent it if they're in it
 *   private  its badge. Not its name, no count, no members, whatever the link
 *            says: anyone can try words here (Ellen, 2026-12-31).
 * It answers nothing for any link until Groups is open to every player.
 */

/** The badges the app offers (its src/lib/groupBadges.ts), as this site's
 *  tile drawings. A badge that isn't here draws the app's own default. */
export const BADGE_FILES = {
  ...Object.fromEntries(
    ['dot', 'bam', 'crak'].flatMap((suit) => Array.from({ length: 9 }, (_, i) => [`${suit}s_${i + 1}_1`, `${suit}_${i + 1}`])),
  ),
  wind_E_1: 'wind_east',
  wind_S_1: 'wind_south',
  wind_W_1: 'wind_west',
  wind_N_1: 'wind_north',
  dragon_R_1: 'dragon_red',
  dragon_G_1: 'dragon_green',
  dragon_W_1: 'dragon_white',
  flower_1: 'flower_1',
  flower_2: 'flower_2',
  flower_3: 'flower_3',
  flower_4: 'flower_4',
  joker_1: 'joker_1',
  blank_1: 'blank',
};

export const badgeFile = (badge) => (Object.hasOwn(BADGE_FILES, badge) ? BADGE_FILES[badge] : BADGE_FILES.dragon_G_1);

/** The address and the sender's code off /g/<address> or
 *  /og/g/<address>.png, held to the app's own shapes (its lib/groupsClient).
 *  `address` is null for anything that couldn't be a group's. */
export function parseGroupLink(url) {
  const m = url.pathname.match(/^\/(?:og\/)?g\/([A-Za-z0-9-]{3,30})(?:\.png)?\/?$/);
  const address = m ? m[1].toLowerCase() : '';
  const by = (url.searchParams.get('by') ?? '').trim().toUpperCase();
  return {
    address: /^[a-z0-9]+(-[a-z0-9]+)*$/.test(address) ? address : null,
    by: /^[A-Z2-9]{8}$/.test(by) ? by : null,
  };
}

/** What a group is called here, and the lines under it: "Public group · 12
 *  members" and "From @ruth". A private group is "Private group" and
 *  nothing else. */
export function groupLines(group) {
  if (group.visibility !== 'public') return { title: 'Private group', kind: null, from: null };
  const n = group.memberCount;
  return {
    title: group.name,
    kind: n ? `Public group · ${n} ${n === 1 ? 'member' : 'members'}` : 'Public group',
    from: group.fromHandle ? `From @${group.fromHandle}` : null,
  };
}

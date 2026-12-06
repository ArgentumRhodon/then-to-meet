import { clampDuration, DEFAULT_DURATION } from '$lib/analysis/duration';
import type { MeetingsPerWeek } from '$lib/analysis/meetingSets';
import { withGroup } from '$lib/analysis/roles';
import type { Person, Roles, TimeRange } from '$lib/types';
import { isAnyEventId } from '$lib/events/id';
import { isEventId } from '$lib/w2m/id';

export interface ShareState {
	id: string | null;
	duration?: number;
	/** The roles the link spells out. With `members`, `shareRoles` fills in who's skipped. */
	roles?: Roles;
	/**
	 * Everyone the link counts, when it names who's in rather than who's skipped: anyone else in
	 * the event is skipped, including people who responded after the link was made.
	 */
	members?: number[];
	/** Name of the group the link was made from, shown to whoever opens it. */
	group?: string;
	/** Specific times the link points at. */
	picks?: TimeRange[];
	/** Meetings a week, when the link is about two or three. */
	perWeek?: MeetingsPerWeek;
	/** The sharer's timezone, used to spell out times in link previews. */
	zone?: string;
}

export interface ShareLink {
	id: string;
	duration: number;
	roles: Roles;
	/**
	 * The IDs of everyone in the event. Given them, the link names the people who are in whenever
	 * that's shorter than naming the ones skipped, as it is for a small group in a big poll.
	 */
	people?: number[];
	group?: string | null;
	picks?: TimeRange[];
	perWeek?: MeetingsPerWeek;
	zone?: string | null;
}

const MAX_GROUP_NAME = 60;
/** More picked times than anyone would share by hand; keeps a crafted link from getting silly. */
const MAX_PICKS = 10;

const idList = (value: string | null): number[] =>
	(value ?? '')
		.split(',')
		.map(Number)
		.filter((n) => Number.isInteger(n) && n > 0);

const isZone = (zone: string): boolean => {
	try {
		new Intl.DateTimeFormat('en-US', { timeZone: zone });
		return true;
	} catch {
		return false;
	}
};

/**
 * Reads `?e=<id>&d=60&opt=1,2&skip=3&g=<group>&at=<unix>,<unix>&len=90,60&n=2&tz=<zone>`, and
 * v1's bare `?<id>` links. `len` gives each picked time's length when it isn't the meeting length.
 * In place of `skip`, `in=4,5` names the required people, and everyone but them and `opt` is
 * skipped.
 */
export const readShareParams = (url: URL): ShareState => {
	const params = url.searchParams;
	let id = params.get('e');
	if (!id) {
		const bare = decodeURIComponent(url.search.slice(1));
		if (isEventId(bare)) id = bare; // v1 links only ever held When2Meet IDs
	}
	if (!id || !isAnyEventId(id)) return { id: null };

	const state: ShareState = { id };
	const duration = Number(params.get('d'));
	const hasDuration = Number.isFinite(duration) && duration > 0;
	if (hasDuration) state.duration = clampDuration(duration);

	// Full state links (from shareSearch) always carry `d`, so no opt/skip there means
	// "everyone required". A bare `?e=` link falls back to the viewer's saved setup.
	if (params.has('d') || params.has('opt') || params.has('skip') || params.has('in')) {
		const roles: Roles = {};
		const optional = idList(params.get('opt'));
		for (const pid of optional) roles[pid] = 'optional';
		for (const pid of idList(params.get('skip'))) roles[pid] = 'skip';
		state.roles = roles;
		// Who's skipped depends on who's in the event, which only whoever has it can say.
		if (params.has('in')) state.members = [...new Set([...idList(params.get('in')), ...optional])];
	}

	const group = params.get('g')?.trim().replace(/\s+/g, ' ').slice(0, MAX_GROUP_NAME);
	if (group) state.group = group;

	const starts = idList(params.get('at')).slice(0, MAX_PICKS);
	if (starts.length) {
		const lengths = idList(params.get('len'));
		// Picked times keep the length the link gave them, even one the length buttons don't offer.
		state.picks = starts.map((start, i) => {
			const len = Math.min(lengths[i] ?? (hasDuration ? duration : DEFAULT_DURATION), 24 * 60);
			return { start, end: start + len * 60 };
		});
	}

	const perWeek = params.get('n');
	if (perWeek === '2' || perWeek === '3') state.perWeek = Number(perWeek) as 2 | 3;

	const zone = params.get('tz');
	if (zone && isZone(zone)) state.zone = zone;
	return state;
};

/**
 * The roles a link asks for in an event with these people, or undefined when it leaves them to
 * the viewer's saved setup. A link that names who's in skips everyone else.
 */
export const shareRoles = (
	share: Pick<ShareState, 'roles' | 'members'>,
	people: Person[]
): Roles | undefined =>
	share.roles && share.members
		? withGroup(share.roles, { members: share.members }, people)
		: share.roles;

export const shareSearch = ({
	id,
	duration,
	roles,
	people,
	group,
	picks,
	perWeek,
	zone
}: ShareLink): string => {
	const params = new URLSearchParams({ e: id, d: String(duration) });
	const opt = Object.keys(roles).filter((pid) => roles[Number(pid)] === 'optional');
	const skip = Object.keys(roles)
		.filter((pid) => roles[Number(pid)] === 'skip')
		.join(',');
	const required = people?.filter((pid) => (roles[pid] ?? 'required') === 'required').join(',');
	// Whichever is shorter to spell out: the people who are in, or the people who aren't.
	if (skip && required !== undefined && required.length < skip.length) params.set('in', required);
	if (opt.length) params.set('opt', opt.join(','));
	if (skip && !params.has('in')) params.set('skip', skip);
	if (group) params.set('g', group);
	if (picks?.length) {
		params.set('at', picks.map((p) => p.start).join(','));
		const lengths = picks.map((p) => (p.end - p.start) / 60);
		if (lengths.some((len) => len !== duration)) params.set('len', lengths.join(','));
	}
	if (perWeek && perWeek > 1) params.set('n', String(perWeek));
	if (zone) params.set('tz', zone);
	// Commas and slashes read better than %2C and %2F in a shared link and are safe in a query.
	return '?' + params.toString().replaceAll('%2C', ',').replaceAll('%2F', '/');
};

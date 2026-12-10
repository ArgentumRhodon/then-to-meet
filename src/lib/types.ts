export interface Person {
	id: number;
	name: string;
	/** ThenToMeet entries only: this person set a password, so changing their times needs it. */
	locked?: boolean;
	/** ThenToMeet entries only: the account that responded under this name, if they were signed in. */
	uid?: string;
	/**
	 * ThenToMeet entries only: the account took this name over after someone else added it (an
	 * imported person's, say), so it can't take it out of the event the way it can one it added.
	 */
	claimed?: boolean;
}

export interface Slot {
	/** Unix seconds for the start of the slot. */
	time: number;
	/** IDs of the people available during this slot. */
	available: number[];
}

/** An event as the analysis sees it, whichever service it came from. */
export interface W2MEvent {
	id: string;
	title: string;
	/**
	 * "Days of the week" events aren't tied to real dates. When2Meet stores them as
	 * 1970s timestamps whose UTC wall-clock is the intended time, so they're always shown in UTC.
	 */
	weekly: boolean;
	/** Length of one slot in seconds (15 minutes on When2Meet). */
	slotSeconds: number;
	/** Sorted by time. */
	slots: Slot[];
	/** Only people who marked at least one slot. */
	people: Person[];
	/** People who signed in but haven't marked any times yet. */
	noTimes: Person[];
	fetchedAt: number;
	/**
	 * Where the event lives. ThenToMeet's own events (see `$lib/events/model`) say so. Missing means
	 * a When2Meet poll as parsed, which is only ever on its way to being imported, or the demo.
	 */
	source?: 'when2meet' | 'thentomeet';
	/** For a ThenToMeet event imported from When2Meet, the ID of the poll it was copied from. */
	importedFrom?: string;
	/** ThenToMeet events only: the account that owns the event, who can manage it. */
	ownerId?: string;
	/** ThenToMeet events only: accounts the owner made admins, who can manage it but not delete it. */
	adminUids?: string[];
	/** ThenToMeet events only: the event's groups of people, shared by everyone who opens it. */
	groups?: PeopleGroup[];
}

/** A stretch of time as Unix seconds, `end` exclusive. */
export interface TimeRange {
	start: number;
	end: number;
}

export type Role = 'required' | 'optional' | 'skip';

export type Roles = Record<number, Role>;

export interface PeopleGroup {
	id: string;
	name: string;
	/** Person IDs, which are only stable within one event, so groups belong to one event. */
	members: number[];
	/** Each member's role while this group is viewed; like the event's own roles, missing means required. */
	roles?: Roles;
}

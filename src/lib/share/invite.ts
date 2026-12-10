/**
 * The plain link to an event, for asking people to add their times. It carries none of the
 * sharer's setup (roles, meeting length, picked times), so whoever opens it starts from their own.
 */
export const inviteLink = (origin: string, id: string): string =>
	`${origin}/?e=${encodeURIComponent(id)}`;

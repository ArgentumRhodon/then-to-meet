import { formatMinuteOfDay } from '$lib/analysis/format';

/** An hour of the day as the create page writes it: "9 AM", and midnight at either end. */
export const hourLabel = (hour: number): string =>
	hour % 24 === 0 ? 'Midnight' : formatMinuteOfDay(hour * 60);

/**
 * What someone typed into one end of the day's hours, as a whole hour, or null when it isn't a
 * time. Takes "9", "9am", "9:00 PM", "17", "17:00", "noon" and "midnight", and rounds minutes to
 * the nearest hour. Midnight is 0 at the start of the day and 24 at its end. A bare hour with no
 * AM or PM is read as the one that makes a day: "5" for the end of a day that starts at 9 is 5 PM.
 */
export const parseHour = (
	text: string,
	end: 'start' | 'end',
	/** The other end's hour, for reading a bare "5". */
	other: number
): number | null => {
	const raw = text.trim().toLowerCase().replace(/\./g, '');
	if (!raw) return null;
	if (raw === 'noon' || raw === 'midday') return 12;
	if (raw === 'midnight') return end === 'start' ? 0 : 24;

	const match = raw.match(/^(\d{1,2})(?::?(\d{2}))?\s*(a|am|p|pm)?$/);
	if (!match) return null;
	let hour = Number(match[1]);
	const minute = match[2] ? Number(match[2]) : 0;
	const meridiem = match[3]?.[0];
	if (minute > 59) return null;

	if (meridiem) {
		if (hour < 1 || hour > 12) return null;
		hour = (hour % 12) + (meridiem === 'p' ? 12 : 0);
	} else if (hour > 24) {
		return null;
	} else if (hour >= 1 && hour <= 11 && !match[2]) {
		// No AM or PM: the afternoon when the morning wouldn't leave a day.
		if (end === 'end' && hour <= other) hour += 12;
	}

	if (minute >= 30) hour += 1;
	if (end === 'start') return hour === 24 ? null : hour;
	return hour === 0 ? 24 : hour;
};

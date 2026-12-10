/**
 * Colors for a name by role, matching the Required and Optional badges in the people list.
 * Filled against outlined, as there, so the difference doesn't rest on color alone; the text is
 * upright in both, since the badges' is.
 */
export const roleChip = (role: string): string =>
	role === 'optional'
		? 'text-fg-2 ring-1 ring-line-strong ring-inset'
		: 'bg-secondary-soft text-secondary-fg';

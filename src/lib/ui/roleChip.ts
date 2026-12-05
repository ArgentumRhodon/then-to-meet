/**
 * Colors for a name by role, matching the Required and Optional badges in the people list.
 * Optional names are also set in italics, so the difference doesn't rest on color alone.
 */
export const roleChip = (role: string): string =>
	role === 'optional'
		? 'text-fg-2 italic ring-1 ring-line-strong ring-inset'
		: 'bg-secondary-soft text-secondary-fg';

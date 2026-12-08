import { env } from '$env/dynamic/public';

/**
 * Where privacy questions go, from `PUBLIC_CONTACT_EMAIL`: shown on the privacy page. Null when
 * unset or not an address, and the page then has no contact line, so set it before real use.
 */
export const contactEmail = (): string | null => {
	const value = (env.PUBLIC_CONTACT_EMAIL ?? '').trim();
	return /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(value) ? value : null;
};

/*
 * A short highlight on the part of a page a link pointed at, so the eye lands on it: the
 * `.target-pulse` animation in app.css, started on the element the address's `#fragment` names.
 */

let last: { el: Element; at: number } | undefined;

/** Highlights the element the page's address points at, if it marks itself with `data-pulse`. */
export const pulseTarget = (): void => {
	const id = decodeURIComponent(location.hash.slice(1));
	const el = id ? document.getElementById(id) : null;
	if (!el || !('pulse' in (el as HTMLElement).dataset)) return;
	// Asked for twice by one navigation (the link and the page both do): once is enough.
	const now = performance.now();
	if (last?.el === el && now - last.at < 300) return;
	last = { el, at: now };
	// Taking the class off and reading the layout lets the same element pulse again.
	el.classList.remove('target-pulse');
	void (el as HTMLElement).offsetWidth;
	el.classList.add('target-pulse');
	el.addEventListener('animationend', () => el.classList.remove('target-pulse'), { once: true });
};

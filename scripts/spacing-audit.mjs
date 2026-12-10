#!/usr/bin/env node
/**
 * Spacing audit: opens each page in Playwright, screenshots it, and flags spacing that is off the
 * 4px grid.
 *
 *   npm run audit:spacing                        (dev server must be running; default :5180)
 *   node scripts/spacing-audit.mjs --base http://localhost:5181 --strict
 *
 * For every rendered element it reads the computed padding, margin and gap and flags any value that
 * isn't a whole multiple of the grid (4px, Tailwind's spacing step: p-1 = 4px, p-2 = 8px, ...).
 * It also measures the actual space between siblings in each flex/grid/block container and flags
 * runs where it's uneven (8, 8, 14, 8), the "weird gap" a token audit can't see.
 *
 * Every page runs at several root font sizes (16, 18 and 20px by default), the way a browser's text
 * size setting changes them, since rem-based spacing is only on the grid at one of them.
 *
 * Output goes to spacing-audit/ (gitignored): a plain and an annotated full-page PNG per page and
 * viewport (red = off-grid spacing, orange = uneven siblings), report.json, and report.md. In dev,
 * Svelte tags each element with its source location, so findings carry a file:line.
 *
 * Options:
 *   --base <url>      app origin (default http://localhost:5180)
 *   --out <dir>       output directory (default spacing-audit)
 *   --grid <px>       grid step (default 4)
 *   --only <names>    comma-separated page names to run (see PAGES below)
 *   --font-sizes <px> comma-separated root font sizes to test (default 16,18,20)
 *   --no-rhythm       skip the uneven-sibling check
 *   --strict          exit 1 when anything off-grid is found (for CI)
 */
import { chromium } from 'playwright';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const BASE = opt('base', 'http://localhost:5180').replace(/\/$/, '');
const OUT = path.resolve(opt('out', 'spacing-audit'));
const GRID = Number(opt('grid', '4'));
const ONLY = opt('only', '')
	.split(',')
	.map((s) => s.trim())
	.filter(Boolean);
const RHYTHM = !flag('no-rhythm');
const STRICT = flag('strict');
const FONT_SIZES = opt('font-sizes', '16,18,20').split(',').map(Number).filter(Boolean);

/** Pages and states to visit. `setup` runs after load, e.g. to open a menu. */
const PAGES = [
	{ name: 'home', path: '/' },
	{ name: 'new', path: '/new' },
	{ name: 'privacy', path: '/privacy' },
	{ name: 'event', path: '/?e=demo' },
	{
		name: 'event-share',
		path: '/?e=demo',
		setup: (page) => page.getByRole('button', { name: 'Share', exact: true }).click()
	},
	{
		name: 'event-settings',
		path: '/?e=demo',
		setup: (page) => page.locator('button[title^="Account, theme"]:visible').first().click()
	},
	{
		name: 'event-zone',
		path: '/?e=demo',
		setup: (page) => page.getByRole('button', { name: /Change timezone/ }).click()
	},
	{
		name: 'event-tour',
		path: '/?e=demo',
		setup: (page) => page.getByRole('button', { name: 'Take tour' }).click()
	}
];

const VIEWPORTS = [
	{ name: 'desktop', width: 1440, height: 900 },
	{ name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true }
];

/** Runs in the page: collects findings and draws the overlay. */
function inspect({ grid, rhythm }) {
	const PROPS = [
		'padding-top',
		'padding-right',
		'padding-bottom',
		'padding-left',
		'margin-top',
		'margin-right',
		'margin-bottom',
		'margin-left',
		'row-gap',
		'column-gap'
	];
	const offGrid = (v) => Math.abs(v / grid - Math.round(v / grid)) * grid > 0.25;
	const px = (s) => (s && s.endsWith('px') ? parseFloat(s) : NaN);

	const describe = (el) => {
		let s = el.tagName.toLowerCase();
		if (el.id) s += `#${el.id}`;
		const cls = typeof el.className === 'string' ? el.className : el.getAttribute('class') || '';
		const kept = cls
			.split(/\s+/)
			.filter((c) => c && !c.startsWith('svelte-'))
			.slice(0, 8);
		if (kept.length) s += ` "${kept.join(' ')}"`;
		return s;
	};
	const source = (el) => {
		for (let n = el; n; n = n.parentElement) {
			const loc = n.__svelte_meta?.loc;
			// Inside a library component (an icon), the useful place is where it's used.
			if (loc && !String(loc.file).includes('node_modules')) {
				const file = String(loc.file).replace(/^.*?\/src\//, 'src/');
				return `${file}:${loc.line}${n === el ? '' : ' (parent)'}`;
			}
		}
		return null;
	};
	const visible = (el, cs) => {
		if (cs.display === 'none' || cs.visibility === 'hidden' || cs.display === 'contents')
			return false;
		const r = el.getBoundingClientRect();
		return r.width > 0 && r.height > 0;
	};
	// Visually hidden (sr-only) content is 1x1 with -1px margins; not spacing anyone sees.
	const srOnly = (el, cs) => {
		if (cs.clipPath.startsWith('inset(50%') || cs.clip === 'rect(0px, 0px, 0px, 0px)') return true;
		const r = el.getBoundingClientRect();
		return r.width <= 1 && r.height <= 1;
	};
	const classes = (el) =>
		typeof el.className === 'string' ? el.className : el.getAttribute('class') || '';

	const findings = [];
	const elements = [...document.body.querySelectorAll('*')].filter(
		(el) => !el.closest('svg') || el.tagName.toLowerCase() === 'svg'
	);

	for (const el of elements) {
		if (el.dataset.spacingOverlay !== undefined) continue;
		const cs = getComputedStyle(el);
		if (!visible(el, cs) || srOnly(el, cs)) continue;
		const cls = classes(el);
		const parentDisplay = el.parentElement ? getComputedStyle(el.parentElement).display : '';
		const isFlexOrGrid = /flex|grid/.test(cs.display);
		const bad = [];
		for (const prop of PROPS) {
			const raw = cs.getPropertyValue(prop);
			const v = px(raw);
			if (!Number.isFinite(v) || v === 0) continue;
			if (prop.endsWith('gap') && !isFlexOrGrid) continue;
			// A 1px gap lets the background through as a hairline divider: a rule, not spacing.
			if (prop.endsWith('gap') && v === 1) continue;
			// `auto` margins resolve to px in computed style; skip the ones that are clearly auto.
			if (prop.startsWith('margin')) {
				const side = prop.split('-')[1];
				const horizontal = side === 'left' || side === 'right';
				if (/(^|\s|:)-?m[xytrblse]?-auto(\s|$)/.test(cls)) {
					const autoSide =
						/(^|\s|:)m-auto/.test(cls) ||
						(horizontal && /(^|\s|:)mx-auto/.test(cls)) ||
						(!horizontal && /(^|\s|:)my-auto/.test(cls)) ||
						(side === 'left' && /(^|\s|:)m[ls]-auto/.test(cls)) ||
						(side === 'right' && /(^|\s|:)m[re]-auto/.test(cls)) ||
						(side === 'top' && /(^|\s|:)mt-auto/.test(cls)) ||
						(side === 'bottom' && /(^|\s|:)mb-auto/.test(cls));
					if (autoSide) continue;
				}
				// A block centred with margin-inline: auto from a stylesheet.
				if (horizontal && Math.abs(px(cs.marginLeft) - px(cs.marginRight)) < 0.5 && v > 16)
					continue;
				// Flex/grid children with auto margins pushing them over.
				if (
					horizontal &&
					/flex|grid/.test(parentDisplay) &&
					v > 24 &&
					!/(^|\s)-?m[xlrse]-/.test(cls)
				)
					continue;
			}
			if (offGrid(Math.abs(v))) bad.push({ prop, value: v });
		}
		if (bad.length) {
			findings.push({
				kind: 'off-grid',
				element: describe(el),
				source: source(el),
				detail: bad.map((b) => `${b.prop}: ${+b.value.toFixed(2)}px`).join(', '),
				props: bad,
				rect: rectOf(el)
			});
		}
	}

	if (rhythm) {
		for (const parent of elements) {
			const pcs = getComputedStyle(parent);
			if (!visible(parent, pcs)) continue;
			const kids = [...parent.children].filter((c) => {
				if (c.dataset.spacingOverlay !== undefined) return false;
				const cs = getComputedStyle(c);
				return (
					visible(c, cs) &&
					!srOnly(c, cs) &&
					cs.position !== 'absolute' &&
					cs.position !== 'fixed' &&
					!/^(inline|inline-block)$/.test(cs.display)
				);
			});
			if (kids.length < 3) continue;
			const rects = kids.map((k) => k.getBoundingClientRect());
			// Decide the axis: a column if every child starts below the previous one.
			const column = rects.every((r, i) => i === 0 || r.top >= rects[i - 1].bottom - 0.5);
			const row = rects.every((r, i) => i === 0 || r.left >= rects[i - 1].right - 0.5);
			if (!column && !row) continue; // wrapped or overlapping: skip
			const gaps = rects
				.slice(1)
				.map((r, i) => (column ? r.top - rects[i].bottom : r.left - rects[i].right));
			const rounded = gaps.map((g) => Math.round(g * 2) / 2);
			const min = Math.min(...rounded);
			const max = Math.max(...rounded);
			// Uneven: the run mostly agrees but one or two gaps stray (by more than a pixel).
			if (max - min <= 1) continue;
			const counts = new Map();
			for (const g of rounded) counts.set(g, (counts.get(g) || 0) + 1);
			const [mode, modeCount] = [...counts].sort((a, b) => b[1] - a[1])[0];
			if (modeCount < 2 || modeCount === rounded.length) continue;
			// Only a lone stray in an otherwise steady run is weird. A run of different gaps (a heading
			// group, then sections) is hierarchy, not a mistake.
			const near = (g) => Math.abs(g - mode) <= 1;
			const strays = rounded
				.map((g, i) => ({ g, i }))
				.filter(
					({ g, i }) =>
						!near(g) &&
						(i === 0 || near(rounded[i - 1])) &&
						(i === rounded.length - 1 || near(rounded[i + 1]))
				);
			if (!strays.length) continue;
			findings.push({
				kind: 'uneven',
				element: describe(parent),
				source: source(parent),
				detail: `${column ? 'vertical' : 'horizontal'} gaps between children: ${rounded.join(', ')}px (most are ${mode}px)`,
				strays: strays.map(({ g, i }) => ({
					between: [describe(kids[i]), describe(kids[i + 1])],
					gap: g
				})),
				rect: rectOf(parent)
			});
		}
	}

	// Overlay: boxes over each finding, numbered to match the report.
	const layer = document.createElement('div');
	layer.dataset.spacingOverlay = '';
	layer.style.cssText = `position:absolute;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none;`;
	findings.forEach((f, i) => {
		const { x, y, w, h } = f.rect;
		const color = f.kind === 'off-grid' ? '#e11d48' : '#f59e0b';
		const box = document.createElement('div');
		box.dataset.spacingOverlay = '';
		box.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;outline:2px solid ${color};outline-offset:-1px;background:${color}14;`;
		const tag = document.createElement('div');
		tag.dataset.spacingOverlay = '';
		tag.textContent = String(i + 1);
		tag.style.cssText = `position:absolute;left:0;top:0;transform:translateY(-100%);font:600 10px/1 ui-monospace,monospace;color:#fff;background:${color};padding:2px 3px;`;
		box.appendChild(tag);
		layer.appendChild(box);
	});
	document.body.appendChild(layer);

	return findings;

	function rectOf(el) {
		const r = el.getBoundingClientRect();
		return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
	}
}

async function run() {
	await rm(OUT, { recursive: true, force: true });
	await mkdir(OUT, { recursive: true });

	const browser = await chromium.launch();
	const report = [];
	const pages = ONLY.length ? PAGES.filter((p) => ONLY.includes(p.name)) : PAGES;

	for (const size of FONT_SIZES)
		for (const vp of VIEWPORTS) {
			const context = await browser.newContext({
				viewport: { width: vp.width, height: vp.height },
				deviceScaleFactor: 1,
				isMobile: vp.isMobile,
				hasTouch: vp.hasTouch,
				colorScheme: 'light',
				reducedMotion: 'reduce'
			});
			for (const def of pages) {
				const page = await context.newPage();
				// The browser's own text size setting (Settings > Appearance > Font size), which is what
				// rem resolves against when the page doesn't set a root size.
				const cdp = await context.newCDPSession(page);
				await cdp.send('Page.enable');
				await cdp.send('Page.setFontSizes', {
					fontSizes: { standard: size, fixed: Math.round(size * 0.8125) }
				});
				const id = `${def.name}-${vp.name}-${size}px`;
				const entry = {
					page: def.name,
					viewport: `${vp.name}@${size}px`,
					url: BASE + def.path,
					findings: []
				};
				try {
					await page.goto(BASE + def.path, { waitUntil: 'networkidle', timeout: 30000 });
					await page.waitForTimeout(400);
					if (def.setup) {
						await def.setup(page);
						await page.waitForTimeout(500);
					}
					await page.screenshot({ path: path.join(OUT, `${id}.png`), fullPage: true });
					const root = await page.evaluate(
						() => getComputedStyle(document.documentElement).fontSize
					);
					if (root !== `${size}px`)
						throw new Error(`root font size is ${root}, expected ${size}px`);
					entry.findings = await page.evaluate(inspect, { grid: GRID, rhythm: RHYTHM });
					await page.screenshot({ path: path.join(OUT, `${id}.annotated.png`), fullPage: true });
				} catch (err) {
					entry.error = String(err.message || err).split('\n')[0];
				}
				await page.close();
				report.push(entry);
				const off = entry.findings.filter((f) => f.kind === 'off-grid').length;
				const uneven = entry.findings.filter((f) => f.kind === 'uneven').length;
				console.log(
					`${id.padEnd(34)} ${entry.error ? `skipped: ${entry.error}` : `${off} off-grid, ${uneven} uneven`}`
				);
			}
			await context.close();
		}
	await browser.close();

	await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, '\t'));
	await writeFile(path.join(OUT, 'report.md'), markdown(report));

	const totalOff = report.reduce(
		(n, e) => n + e.findings.filter((f) => f.kind === 'off-grid').length,
		0
	);
	const totalUneven = report.reduce(
		(n, e) => n + e.findings.filter((f) => f.kind === 'uneven').length,
		0
	);
	const skipped = report.filter((e) => e.error).length;
	console.log(
		`\n${totalOff} off-grid, ${totalUneven} uneven${skipped ? `, ${skipped} of ${report.length} pages SKIPPED (is the dev server running at ${BASE}?)` : ''}. Report: ${path.relative(process.cwd(), OUT)}/report.md`
	);
	if (STRICT && (totalOff > 0 || skipped > 0)) process.exit(1);
}

function markdown(report) {
	const lines = [`# Spacing audit`, '', `Grid: ${GRID}px. Base: ${BASE}.`, ''];
	// Group off-grid findings across pages by source + detail, so a shared component shows once.
	const grouped = new Map();
	for (const e of report)
		for (const f of e.findings.filter((f) => f.kind === 'off-grid')) {
			const key = `${f.source ?? f.element}|${f.detail}`;
			const g = grouped.get(key) ?? { ...f, where: new Set() };
			g.where.add(`${e.page}/${e.viewport}`);
			grouped.set(key, g);
		}
	lines.push(`## Off-grid spacing (${grouped.size} distinct)`, '');
	if (!grouped.size) lines.push('None.', '');
	for (const g of [...grouped.values()].sort((a, b) =>
		String(a.source).localeCompare(String(b.source))
	))
		lines.push(
			`- \`${g.source ?? '?'}\` ${g.detail}  \n  \`${g.element}\` on ${[...g.where].join(', ')}`
		);
	lines.push('');
	// Uneven runs, grouped the same way; the numbers match the boxes in each annotated screenshot.
	const uneven = new Map();
	for (const e of report)
		e.findings.forEach((f, i) => {
			if (f.kind !== 'uneven') return;
			const key = `${f.source ?? f.element}|${f.detail}`;
			const g = uneven.get(key) ?? { ...f, where: new Map() };
			const at = `${e.page}/${e.viewport}`;
			g.where.set(at, [...(g.where.get(at) ?? []), i + 1]);
			uneven.set(key, g);
		});
	lines.push(`## Uneven sibling spacing (${uneven.size} distinct)`, '');
	if (!uneven.size) lines.push('None.', '');
	for (const g of uneven.values()) {
		const where = [...g.where].map(([at, ns]) => `${at} #${ns.join(',#')}`).join('; ');
		lines.push(`- \`${g.source ?? '?'}\` ${g.detail}  \n  \`${g.element}\` on ${where}`);
		for (const s of g.strays)
			lines.push(`  - ${s.gap}px between \`${s.between[0]}\` and \`${s.between[1]}\``);
	}
	lines.push('');
	const errors = report.filter((e) => e.error);
	if (errors.length) {
		lines.push('## Skipped', '');
		for (const e of errors) lines.push(`- ${e.page}/${e.viewport}: ${e.error}`);
	}
	return lines.join('\n') + '\n';
}

run().catch((err) => {
	console.error(err);
	process.exit(1);
});

#!/usr/bin/env node
/**
 * Spacing lint: the static half of the spacing audit (scripts/spacing-audit.mjs checks the rendered
 * page). Fails on padding, margin, gap and offsets that leave the 4px grid:
 *
 * - Tailwind spacing and offset utilities with a half step or an arbitrary value: `px-2.5`,
 *   `mt-0.5`, `gap-1.5`, `mb-[3px]`, `py-px`, `-top-[0.4em]`. Whole steps only: 1 = 4px, 2 = 8px,
 *   3 = 12px, ... (The step is `--spacing: 4px` in app.css, so these hold at any text size.)
 * - CSS declarations (app.css, <style> blocks, `style:` directives) for padding, margin, gap,
 *   inset/top/left/... and scroll-margin/padding whose lengths aren't px on the grid: `padding: 10px`,
 *   and any rem or em (`margin-top: 1rem` is 18px at an 18px browser default). Write them as
 *   `calc(var(--spacing) * N)` or px.
 * - A rem or em inside an arbitrary calc() class, e.g. `w-[calc(100vw-1.5rem)]`: that gutter is
 *   spacing too. Use px.
 *
 * `gap-px` is allowed: a 1px gap that lets the background show through as a hairline divider is a
 * rule, not spacing.
 *
 *   npm run lint:spacing
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve('src');
const GRID = 4;

const SPACING = String.raw`-?(?:p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left|start|end|scroll-[mp][xytrblse]?)`;
// A class token: optional variants (`sm:`, `hover:`), the utility, then a bad value.
const CLASS_RE = new RegExp(
	String.raw`(?<![\w-])(?:[\w-]+:)*(${SPACING})-(\d+\.\d+|px|\[[^\]\s]+\])(?![\w.-])`,
	'g'
);
const ALLOWED_CLASSES = new Set(['gap-px', 'gap-x-px', 'gap-y-px']);

const DECL_RE = new RegExp(
	String.raw`(?<![\w-])((?:scroll-)?(?:padding|margin)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?|(?:row-|column-)?gap|inset(?:-(?:inline|block))?|top|right|bottom|left)\s*[:=]\s*"?([^;"}\n]+)`,
	'g'
);
const LENGTH_RE = /(-?\d*\.?\d+)(px|rem|em)\b/g;
const CALC_REM_RE = /\[[^\]\s]*calc\([^\]\s]*?\d(?:rem|em)\b[^\]\s]*\]/g;
const STYLE_DIRECTIVE_RE = /style:(scroll-)?(padding|margin|gap|inset|top|right|bottom|left)/;

async function* walk(dir) {
	for (const entry of await readdir(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) yield* walk(full);
		else if (/\.(svelte|css)$/.test(entry.name)) yield full;
	}
}

const onGrid = (px) => Math.abs(px / GRID - Math.round(px / GRID)) < 1e-6;

const problems = [];
for await (const file of walk(ROOT)) {
	const text = await readFile(file, 'utf8');
	const rel = path.relative(process.cwd(), file).replaceAll('\\', '/');
	const isStyle = file.endsWith('.css');
	const lines = text.split('\n');
	let inStyle = false;
	let inScript = false;
	lines.forEach((line, i) => {
		const report = (text, why) => problems.push({ file: rel, line: i + 1, text, why });
		if (/<script[\s>]/.test(line)) inScript = true;
		if (/<style[\s>]/.test(line)) inStyle = true;
		const css = isStyle || inStyle || STYLE_DIRECTIVE_RE.test(line);
		const script = inScript;
		if (/<\/style>/.test(line)) inStyle = false;
		if (/<\/script>/.test(line)) inScript = false;
		// Script blocks hold logic (`top: rect.top`), not styles; markup and CSS are what's checked.
		if (script) return;

		for (const m of line.matchAll(CLASS_RE)) {
			const util = `${m[1]}-${m[2]}`.replace(/^-/, '');
			if (ALLOWED_CLASSES.has(util)) continue;
			// In CSS, only look inside @apply.
			if (css && !/@apply/.test(line)) continue;
			report(m[0], 'off-grid utility');
		}
		for (const m of line.matchAll(CALC_REM_RE))
			report(m[0], 'rem/em in a calc() gutter scales with text size; use px');

		if (!css) return;
		for (const m of line.matchAll(DECL_RE)) {
			for (const len of m[2].matchAll(LENGTH_RE)) {
				const n = parseFloat(len[1]);
				if (n === 0) continue;
				if (len[2] !== 'px') {
					report(
						`${m[1]}: ${len[0]}`,
						`${len[2]} scales with text size; use px or calc(var(--spacing) * N)`
					);
					continue;
				}
				if (!onGrid(Math.abs(n))) report(`${m[1]}: ${len[0]}`, `${n}px is off the ${GRID}px grid`);
			}
		}
	});
}

for (const p of problems) console.log(`${p.file}:${p.line}  ${p.text}  (${p.why})`);
if (problems.length) {
	console.log(`\n${problems.length} spacing value(s) off the ${GRID}px grid.`);
	process.exit(1);
}
console.log(`Spacing is on the ${GRID}px grid.`);

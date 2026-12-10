#!/usr/bin/env node
/**
 * Spacing lint: the static half of the spacing audit (scripts/spacing-audit.mjs checks the rendered
 * page). Fails on padding, margin and gap that leave the 4px grid:
 *
 * - Tailwind spacing utilities with a half step or an arbitrary value: `px-2.5`, `mt-0.5`,
 *   `gap-1.5`, `mb-[3px]`, `py-px`. Whole steps only: 1 = 4px, 2 = 8px, 3 = 12px, ...
 * - CSS declarations (app.css, <style> blocks, `style:` directives) whose lengths aren't a multiple
 *   of 4px: `margin-top: 0.15rem`, `padding: 10px`, `gap: 0.375rem`. Write them as
 *   `calc(var(--spacing) * N)` or a rem/px value on the grid.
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
const ROOT_PX = 16;

const SPACING = String.raw`-?(?:p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy])`;
// A class token: optional variants (`sm:`, `hover:`), the utility, then a bad value.
const CLASS_RE = new RegExp(
	String.raw`(?<![\w-])(?:[\w-]+:)*(${SPACING})-(\d+\.\d+|px|\[[^\]\s]+\])(?![\w.-])`,
	'g'
);
const ALLOWED_CLASSES = new Set(['gap-px', 'gap-x-px', 'gap-y-px']);

const DECL_RE =
	/(?<![\w-])((?:padding|margin|gap|row-gap|column-gap)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?)\s*[:=]\s*"?([^;"}\n]+)/g;
const LENGTH_RE = /(-?\d*\.?\d+)(px|rem|em)\b/g;

async function* walk(dir) {
	for (const entry of await readdir(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) yield* walk(full);
		else if (/\.(svelte|css|ts|js)$/.test(entry.name) && !/\.test\.ts$/.test(entry.name))
			yield full;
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
	lines.forEach((line, i) => {
		if (/<style[\s>]/.test(line)) inStyle = true;
		const css = isStyle || inStyle || /style:(padding|margin|gap)/.test(line);
		if (/<\/style>/.test(line)) inStyle = false;

		for (const m of line.matchAll(CLASS_RE)) {
			const util = `${m[1]}-${m[2]}`.replace(/^-/, '');
			if (ALLOWED_CLASSES.has(util)) continue;
			// In CSS, only look inside @apply.
			if (css && !/@apply/.test(line)) continue;
			problems.push({ file: rel, line: i + 1, text: m[0], why: 'off-grid utility' });
		}
		if (!css) return;
		for (const m of line.matchAll(DECL_RE)) {
			for (const len of m[2].matchAll(LENGTH_RE)) {
				const n = parseFloat(len[1]);
				if (n === 0) continue;
				if (len[2] === 'em') {
					problems.push({
						file: rel,
						line: i + 1,
						text: `${m[1]}: ${len[0]}`,
						why: 'em spacing follows the font size, off the grid'
					});
					continue;
				}
				const px = len[2] === 'rem' ? n * ROOT_PX : n;
				if (!onGrid(Math.abs(px)))
					problems.push({
						file: rel,
						line: i + 1,
						text: `${m[1]}: ${len[0]}`,
						why: `${px}px is off the ${GRID}px grid`
					});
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

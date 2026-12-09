<script lang="ts">
	import { hourLabel, parseHour } from './hours';

	/**
	 * The hours of the day an event covers: a track with a handle at each end, and the two ends
	 * as fields to type into. Whole hours, from midnight to midnight, and the day is at least an
	 * hour long. A press on the track moves whichever handle is nearer and keeps dragging it.
	 */
	let { start = $bindable(9), end = $bindable(17) }: { start: number; end: number } = $props();

	const HOURS = 24;
	const TICKS = [0, 6, 12, 18, 24];

	let track = $state<HTMLElement>();
	let dragging = $state<'start' | 'end' | null>(null);

	/** What the fields show; set from the hours whenever they change, and read back on commit. */
	let startText = $state('');
	let endText = $state('');
	$effect(() => {
		startText = hourLabel(start);
	});
	$effect(() => {
		endText = hourLabel(end);
	});

	const set = (which: 'start' | 'end', hour: number) => {
		if (which === 'start') start = Math.max(0, Math.min(end - 1, hour));
		else end = Math.min(HOURS, Math.max(start + 1, hour));
	};

	const hourAt = (clientX: number) => {
		const rect = track!.getBoundingClientRect();
		const ratio = (clientX - rect.left) / rect.width;
		return Math.round(Math.max(0, Math.min(1, ratio)) * HOURS);
	};

	const onpointerdown = (e: PointerEvent) => {
		if (e.button !== 0 || !track) return;
		e.preventDefault();
		const hour = hourAt(e.clientX);
		// The nearer handle; between them or level with both, the one on the side pressed.
		const which =
			hour <= start ? 'start' : hour >= end ? 'end' : hour - start < end - hour ? 'start' : 'end';
		dragging = which;
		set(which, hour);
		track.setPointerCapture(e.pointerId);
		document.getElementById(`${which}-hour-handle`)?.focus({ preventScroll: true });
	};
	const onpointermove = (e: PointerEvent) => {
		if (dragging) set(dragging, hourAt(e.clientX));
	};
	const onpointerup = () => (dragging = null);

	const onkeydown = (which: 'start' | 'end') => (e: KeyboardEvent) => {
		const now = which === 'start' ? start : end;
		const step: Record<string, number> = {
			ArrowLeft: -1,
			ArrowDown: -1,
			ArrowRight: 1,
			ArrowUp: 1,
			PageDown: -3,
			PageUp: 3
		};
		let next: number | null = null;
		if (e.key in step) next = now + step[e.key];
		else if (e.key === 'Home') next = 0;
		else if (e.key === 'End') next = HOURS;
		if (next === null) return;
		e.preventDefault();
		set(which, next);
	};

	/** A typed hour takes effect on Enter or on leaving the field; anything unreadable goes back. */
	const commit = (which: 'start' | 'end') => {
		const text = which === 'start' ? startText : endText;
		const hour = parseHour(text, which, which === 'start' ? end : start);
		if (hour !== null) set(which, hour);
		// Shown again as the app writes it, whether it was taken, clamped or refused.
		startText = hourLabel(start);
		endText = hourLabel(end);
	};

	const fieldKeys = (which: 'start' | 'end') => (e: KeyboardEvent) => {
		if (e.key === 'Enter') {
			e.preventDefault();
			commit(which);
		} else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
			e.preventDefault();
			set(which, (which === 'start' ? start : end) + (e.key === 'ArrowUp' ? 1 : -1));
		}
	};

	const pct = (hour: number) => `${(hour / HOURS) * 100}%`;
	const span = $derived(end - start);
</script>

<div>
	<div class="grid grid-cols-2 gap-3">
		<div>
			<label for="start-hour" class="mb-1 block text-xs text-fg-2">Earliest start</label>
			<input
				id="start-hour"
				class="input tabular"
				type="text"
				inputmode="text"
				autocomplete="off"
				spellcheck="false"
				bind:value={startText}
				onfocus={(e) => e.currentTarget.select()}
				onblur={() => commit('start')}
				onkeydown={fieldKeys('start')}
			/>
		</div>
		<div>
			<label for="end-hour" class="mb-1 block text-xs text-fg-2">Latest end</label>
			<input
				id="end-hour"
				class="input tabular"
				type="text"
				inputmode="text"
				autocomplete="off"
				spellcheck="false"
				bind:value={endText}
				onfocus={(e) => e.currentTarget.select()}
				onblur={() => commit('end')}
				onkeydown={fieldKeys('end')}
			/>
		</div>
	</div>

	<!-- The track reaches past its ends by half a handle, so a handle at midnight sits on it. -->
	<div class="mt-4 px-2.5">
		<!-- A pointer shortcut only: the handles are the sliders, for keyboards and screen readers. -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			bind:this={track}
			class="track relative h-6 touch-none select-none"
			class:dragging
			{onpointerdown}
			{onpointermove}
			{onpointerup}
			onpointercancel={onpointerup}
			onlostpointercapture={onpointerup}
		>
			<div class="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-heat-0"></div>
			<div
				class="fill absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-fg"
				style:left={pct(start)}
				style:right={pct(HOURS - end)}
			></div>
			{#each [{ which: 'start', hour: start, label: 'Earliest start' }, { which: 'end', hour: end, label: 'Latest end' }] as handle (handle.which)}
				<div
					id="{handle.which}-hour-handle"
					class="handle absolute top-1/2 size-5 -translate-1/2 rounded-full border-2 border-fg bg-surface shadow-card pointer-coarse:size-6"
					class:active={dragging === handle.which}
					style:left={pct(handle.hour)}
					role="slider"
					tabindex="0"
					aria-label={handle.label}
					aria-valuemin={handle.which === 'start' ? 0 : start + 1}
					aria-valuemax={handle.which === 'start' ? end - 1 : HOURS}
					aria-valuenow={handle.hour}
					aria-valuetext={hourLabel(handle.hour)}
					onkeydown={onkeydown(handle.which as 'start' | 'end')}
				></div>
			{/each}
		</div>
		<div class="relative mt-1 h-4 text-11 text-fg-3" aria-hidden="true">
			{#each TICKS as tick (tick)}
				<!-- The labels at the ends line up with the track's ends rather than hang past them. -->
				<span
					class="absolute whitespace-nowrap tabular"
					style:left={pct(tick)}
					style:translate={tick === 0 ? '0' : tick === HOURS ? '-100%' : '-50%'}
				>
					{tick % 24 === 0 ? '12 AM' : hourLabel(tick)}
				</span>
			{/each}
		</div>
	</div>
	<p class="mt-2 text-xs text-fg-2 tabular" aria-live="polite">
		{span === 24 ? 'All day' : `${span} ${span === 1 ? 'hour' : 'hours'} a day`}
	</p>
</div>

<style>
	.track {
		cursor: pointer;
	}
	.track.dragging {
		cursor: grabbing;
	}
	.handle {
		cursor: grab;
		transition:
			scale 120ms ease-out,
			box-shadow 120ms ease-out;
	}
	.handle:focus-visible,
	.handle.active {
		outline: none;
		box-shadow:
			0 0 0 2px var(--surface),
			0 0 0 4px var(--focus);
	}
	.handle.active {
		scale: 1.12;
	}
</style>

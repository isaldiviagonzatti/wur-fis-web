<!--
  FoodshedScene — the planner's picture of a foodshed: a line drawing of a
  landscape in which food is grown, processed, moved, sold, eaten and returned
  to the land, under a sky that holds what may change it.

  `selected`: ids of the food-system elements in the plan (drawn inked and tinted).
  `selectable`: ids that can be picked in the current step (they get a marker).
  `focus`: id of the element being hovered or read about elsewhere, or null.
  `labels`: element id -> name, for captions and screen readers.
  `onpick(id)`: a selectable part of the picture was clicked.
  `onhover(id | null)`: the pointer entered or left a part.
  The picture ignores ids it has no part for (SCENE_PARTS lists those it has).

  Food moves along the road between the outermost chosen activities. With
  nothing selectable (the plan summary) chosen parts carry their captions.
-->
<script module>
	// caption: where the caption sits when not above the marker.
	// x, y: where the part's drawing starts (its ground line, left). box: the
	// area that reacts to the pointer, relative to that. pin: where its marker
	// and caption sit, in the picture's own coordinates. chain: its place along
	// the road, for the activities food passes through.
	const PARTS = [
		{ id: 'environmental', x: 0, y: 0, box: [690, 276, 200, 80], pin: [790, 268] },
		{ id: 'production_supply', x: 1000, y: 112, box: [-62, -62, 124, 124], pin: [1068, 62] },
		{ id: 'disturbances', x: 150, y: 112, box: [-8, -48, 150, 150], pin: [215, 54] },
		{ id: 'consumption_demand', x: 1118, y: 478, box: [-22, -160, 96, 160], pin: [1172, 302], anchor: 'end' },
		{ id: 'production', x: 40, y: 600, box: [0, -165, 305, 240], pin: [222, 446], chain: 190 },
		{ id: 'processing', x: 345, y: 484, box: [-6, -118, 130, 122], pin: [384, 366], chain: 405 },
		{ id: 'distribution', x: 500, y: 512, box: [-8, -40, 84, 50], pin: [533, 458], chain: 533 },
		{ id: 'retailing_marketing', x: 722, y: 500, box: [-10, -62, 156, 66], pin: [798, 424], chain: 798 },
		{ id: 'consumption', x: 915, y: 480, box: [-28, -108, 226, 112], pin: [1010, 358], chain: 1010 },
		{ id: 'waste_management', x: 390, y: 652, box: [-8, -44, 126, 52], pin: [476, 600] },
		{ id: 'availability', x: 748, y: 566, box: [-8, -30, 110, 36], pin: [866, 552], anchor: 'start' },
		{ id: 'access', x: 686, y: 509, box: [-14, -46, 44, 50], pin: [694, 450], caption: [694, 546] },
		{ id: 'distribution_trade', x: 1000, y: 676, box: [-10, -52, 132, 76], pin: [1056, 610] }
	];

	export const SCENE_PARTS = PARTS.map((part) => part.id);

	const ROAD =
		'M40 548 C160 530 250 520 340 514 S540 512 650 512 S820 520 915 500 S1080 484 1180 486';
	const CLOUD =
		'M20 50 H120 a22 22 0 0 0 4 -43 a34 34 0 0 0 -64 -14 a26 26 0 0 0 -44 14 a22 22 0 0 0 4 43 z';

	// The field's back and front edges as cubic curves; furrows lie between them.
	const FIELD_BACK = [-30, -55, -62, -55];
	const FIELD_FRONT = [70, 55, 48, 55];
	const edge = (ys) => `C90 ${ys[1]} 200 ${ys[2]} 300 ${ys[3]}`;
	const between = (t) => FIELD_BACK.map((y, i) => y + (FIELD_FRONT[i] - y) * t);
	const FIELD = `M0 ${FIELD_BACK[0]} ${edge(FIELD_BACK)} V${FIELD_FRONT[3]} C200 ${FIELD_FRONT[2]} 90 ${FIELD_FRONT[1]} 0 ${FIELD_FRONT[0]} Z`;
	const FURROWS = [1, 2, 3, 4, 5, 6].map((k) => {
		const ys = between(k / 7);
		return `M0 ${ys[0]} ${edge(ys)}`;
	});
	const SEEDLINGS = [];
	for (let row = 0; row < 7; row++) {
		for (let col = 0; col < 8; col++) {
			SEEDLINGS.push([166 + col * 17 + (row % 2) * 8, -42 + row * 14]);
		}
	}

	function windows(x, y, cols, rows, dx = 11, dy = 14) {
		const marks = [];
		for (let r = 0; r < rows; r++) {
			for (let c = 0; c < cols; c++) marks.push(`M${x + c * dx} ${y + r * dy} v6`);
		}
		return marks.join(' ');
	}
	const TOWER_WINDOWS = windows(69, -90, 3, 6);
	const BLOCK_WINDOWS = windows(176, -68, 3, 4);

	const TREES = [
		[236, 349, 0.85],
		[272, 348, 1.1],
		[306, 349, 0.75],
		[506, 362, 0.8],
		[540, 365, 1.1],
		[578, 368, 0.8],
		[712, 352, 0.85],
		[748, 348, 1.15],
		[790, 344, 0.9],
		[828, 341, 1.2],
		[868, 340, 0.8]
	];
</script>

<script>
	let {
		selected = [],
		selectable = [],
		focus = null,
		labels = {},
		onpick = () => {},
		onhover = () => {}
	} = $props();

	let hovered = $state(null);

	const chosen = $derived(new Set(selected));
	const open = $derived(new Set(selectable));
	const summary = $derived(selectable.length === 0);

	// Food flows along the road between the outermost chosen activities.
	const flow = $derived.by(() => {
		const stops = PARTS.filter((part) => part.chain && chosen.has(part.id)).map((p) => p.chain);
		return stops.length > 1 ? [Math.min(...stops), Math.max(...stops)] : null;
	});

	function name(id) {
		return labels[id] ?? id.replaceAll('_', ' ');
	}

	function hover(id) {
		hovered = id;
		onhover(id);
	}

	function key(event, id) {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		event.preventDefault();
		onpick(id);
	}
</script>

{#snippet part(id, art)}
	{@const spec = PARTS.find((entry) => entry.id === id)}
	{@const isOpen = open.has(id)}
	{@const isChosen = chosen.has(id)}
	{@const lit = focus === id || hovered === id}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex (it is a button whenever it can be focused) -->
	<g
		class={['part', isChosen && 'chosen', isOpen && 'open', lit && 'lit']}
		data-part={id}
		role={isOpen ? 'button' : 'img'}
		tabindex={isOpen ? 0 : undefined}
		aria-label={name(id)}
		aria-pressed={isOpen ? isChosen : undefined}
		onclick={isOpen ? () => onpick(id) : undefined}
		onkeydown={isOpen ? (event) => key(event, id) : undefined}
		onpointerenter={() => hover(id)}
		onpointerleave={() => hover(null)}
		onfocus={() => hover(id)}
		onblur={() => hover(null)}
	>
		<g transform="translate({spec.x} {spec.y})">
			<rect class="hit" x={spec.box[0]} y={spec.box[1]} width={spec.box[2]} height={spec.box[3]} />
			{@render art()}
		</g>
		{#if isOpen}
			<g class="pin" transform="translate({spec.pin[0]} {spec.pin[1]})">
				<circle r="11" />
				{#if isChosen}
					<path d="M-5 0 l3.5 4 l6.5 -8" />
				{:else}
					<path d="M-5 0 h10 M0 -5 v10" />
				{/if}
			</g>
		{/if}
		{#if lit || isOpen || (summary && isChosen)}
			<text
				class="caption"
				x={spec.caption?.[0] ?? spec.pin[0] + ({ end: 12, start: -12 }[spec.anchor] ?? 0)}
				y={spec.caption?.[1] ?? spec.pin[1] - (isOpen ? 20 : 6)}
				text-anchor={spec.anchor ?? 'middle'}>{name(id)}</text
			>
		{/if}
	</g>
{/snippet}

{#snippet woodland()}
	{#each TREES as [x, y, size], index (index)}
		<g transform="translate({x} {y}) scale({size})">
			<path d="M0 0 V-18" />
			{#if index % 3 === 1}
				<path class="tint" d="M0 -50 L13 -14 H-13 Z" />
			{:else}
				<circle class="tint" cy="-30" r="14" />
			{/if}
		</g>
	{/each}
{/snippet}

{#snippet sun()}
	<g class="rays">
		{#each [0, 45, 90, 135, 180, 225, 270, 315] as angle (angle)}
			<path d="M0 -46 V-58" transform="rotate({angle})" />
		{/each}
	</g>
	<circle class="tint" r="34" />
{/snippet}

{#snippet storm()}
	<path class="tint" d={CLOUD} />
	<path class="bolt" d="M72 58 l-13 22 h13 l-11 22" />
	<g class="rain">
		{#each [26, 44, 96, 114] as x (x)}
			<path d="M{x} 62 l-6 16" />
			<path d="M{x - 5} 86 l-6 16" />
		{/each}
	</g>
{/snippet}

{#snippet crane()}
	<path class="tint" d="M12 0 V-112 H56 V0 Z" />
	<path d="M12 -28 H56 M12 -56 H56 M12 -84 H56 M34 -112 V0" />
	<path d="M-8 0 V-150 M-22 -150 H70 M-8 -150 L-20 -132 M-8 -150 L30 -132 M52 -150 V-126" />
	<path d="M47 -126 h10 v8 h-10 z" />
{/snippet}

{#snippet farm()}
	<g transform="translate(60 -85)">
		<path class="tint" d="M-6 -45 L35 -76 L76 -45 Z" />
		<path d="M0 -45 V0 H70 V-45" />
		<path d="M24 0 V-26 H46 V0 M24 -26 L46 0 M46 -26 L24 0" />
		<path class="tint" d="M84 0 V-62 a12 12 0 0 1 24 0 V0 Z" />
		<path d="M84 -40 H108 M84 -20 H108" />
	</g>
	<path class="tint soil" d={FIELD} />
	<g clip-path="url(#scene-field-left)">
		{#each FURROWS as d (d)}
			<path class="bare" {d} />
		{/each}
	</g>
	<g clip-path="url(#scene-field)">
		{#each SEEDLINGS as [x, y] (`${x} ${y}`)}
			<path class="bare" d="M{x - 3} {y - 6} L{x} {y} L{x + 3} {y - 6}" />
		{/each}
	</g>
	<path d="M150 -59 L154 52" />
{/snippet}

{#snippet mill()}
	<path d="M98 0 V-112 H114 V0" />
	<g class="smoke">
		<circle cx="108" cy="-124" r="5" />
		<circle cx="116" cy="-137" r="7" />
		<circle cx="128" cy="-152" r="9" />
	</g>
	<path class="tint" d="M0 0 V-48 L30 -70 V-48 L60 -70 V-48 L90 -70 V0 Z" />
	<path d="M12 -30 h10 v10 h-10 z M42 -30 h10 v10 h-10 z M72 -30 h10 v10 h-10 z M38 0 V-12 H52 V0" />
{/snippet}

{#snippet truck()}
	<path class="tint" d="M0 -32 H42 V-6 H0 Z" />
	<path d="M42 -24 H56 L66 -13 V-6 H42 Z M49 -20 h6 l5 6 h-11 z" />
	<circle cx="12" cy="-4" r="5.5" />
	<circle cx="54" cy="-4" r="5.5" />
{/snippet}

{#snippet market()}
	{#each [0, 74] as x (x)}
		<g transform="translate({x} 0)">
			<path d="M4 -38 V0 M58 -38 V0 M6 -18 H56 V0 H6 Z" />
			<path
				class="tint"
				d="M2 -54 H60 L66 -38 q-8 8 -16 0 q-8 8 -16 0 q-8 8 -17 0 q-8 8 -17 0 Z"
			/>
			<circle cx="20" cy="-23" r="4.5" />
			<circle cx="31" cy="-23" r="4.5" />
			<circle cx="42" cy="-23" r="4.5" />
		</g>
	{/each}
{/snippet}

{#snippet baskets()}
	{#each [0, 34, 68] as x (x)}
		<g transform="translate({x} 0)">
			<circle cx="8" cy="-17" r="4.5" />
			<circle cx="17" cy="-19" r="4.5" />
			<path class="tint" d="M0 -14 H26 L22 0 H4 Z" />
			<path d="M2 -7 H24" />
		</g>
	{/each}
{/snippet}

{#snippet people()}
	{#each [0, 16] as x (x)}
		<g transform="translate({x} {x ? -2 : 0})">
			<circle class="tint" cy="-34" r="5" />
			<path d="M0 -29 V-13 M0 -13 L-5 0 M0 -13 L5 0 M-6 -20 L0 -25 L6 -20" />
		</g>
	{/each}
	<path class="tint" d="M22 -20 h8 v8 h-8 z" />
{/snippet}

{#snippet town()}
	<g transform="translate(-20 0)">
		<path d="M0 0 V-16" />
		<circle class="tint" cy="-28" r="13" />
	</g>
	<path class="tint" d="M60 0 V-100 H100 V0 Z" />
	<path d={TOWER_WINDOWS} />
	<path class="tint" d="M168 0 V-78 H205 V0 Z" />
	<path d={BLOCK_WINDOWS} />
	<path d="M0 0 V-40 H50 V0 Z M18 0 V-18 H32 V0" />
	<path class="tint" d="M-6 -40 L25 -64 L56 -40 Z" />
	<path d="M108 0 V-46 H160 V0 Z M118 -30 h10 v10 h-10 z M140 -30 h10 v10 h-10 z" />
	<path class="tint" d="M102 -46 L134 -70 L166 -46 Z" />
{/snippet}

{#snippet compost()}
	<path class="tint" d="M4 0 Q18 -26 32 0 Z M40 0 Q54 -18 68 0 Z M76 0 Q90 -10 104 0 Z" />
	<path d="M0 0 V-30 M36 0 V-30 M72 0 V-30 M108 0 V-30 M0 0 H108" />
	<path d="M90 -5 V-18 M90 -18 q-8 -2 -9 -10 q8 0 9 10 M90 -15 q8 -2 9 -10 q-8 0 -9 10" />
{/snippet}

{#snippet ship()}
	<path d="M-4 -34 V-8 M-10 -8 H8" />
	<path class="tint" d="M18 0 V-14 H42 V0 Z M44 0 V-14 H68 V0 Z M31 -14 V-28 H55 V-14 Z" />
	<path d="M76 0 V-24 H92 V0 M80 -18 h8" />
	<path class="tint" d="M0 0 H112 L100 18 H10 Z" />
{/snippet}

<div class="scene">
	<svg viewBox="0 0 1200 750" preserveAspectRatio="xMidYMax meet" role="group" aria-label="A foodshed">
		<defs>
			<clipPath id="scene-field"><path d={FIELD} /></clipPath>
			<clipPath id="scene-field-left"><rect x="0" y="-70" width="150" height="150" /></clipPath>
			{#if flow}
				<clipPath id="scene-flow">
					<rect x={flow[0]} y="440" width={flow[1] - flow[0]} height="140" />
				</clipPath>
			{/if}
		</defs>

		<g class="land">
			<path class="far" d="M-10 330 C150 250 300 250 430 310 S700 240 860 300 S1100 260 3200 300 V2400 H-2000 V330 Z" />
			<path class="near" d="M-10 380 C200 340 380 350 520 372 S900 330 3200 370 V2400 H-2000 V380 Z" />
			<g class="drift"><path class="cloud" d={CLOUD} transform="translate(520 60) scale(0.72)" /></g>
			<g class="drift slow"><path class="cloud" d={CLOUD} transform="translate(770 150) scale(0.5)" /></g>
		</g>

		{@render part('environmental', woodland)}

		<g class={['water', chosen.has('environmental') && 'chosen']}>
			<path
				d="M650 350 C616 400 668 450 636 512 C620 560 700 640 850 676 C960 700 1080 740 3200 730 V650 C1100 670 980 640 880 630 C760 600 660 560 664 512 C694 450 646 400 650 350 Z"
			/>
			<path class="ripple" d="M930 664 q10 -6 20 0 t20 0 M1090 700 q10 -6 20 0 t20 0 M700 600 q8 -5 16 0 t16 0" />
		</g>

		<g class="tufts">
			<path d="M250 700 l-4 -10 M250 700 v-12 M250 700 l4 -10 M560 600 l-4 -10 M560 600 v-12 M560 600 l4 -10 M610 700 l-4 -10 M610 700 v-12 M610 700 l4 -10 M900 580 l-4 -10 M900 580 v-12 M900 580 l4 -10 M80 480 l-4 -10 M80 480 v-12 M80 480 l4 -10 M1150 580 l-4 -10 M1150 580 v-12 M1150 580 l4 -10" />
		</g>

		{@render part('production_supply', sun)}
		{@render part('disturbances', storm)}
		{@render part('consumption_demand', crane)}
		{@render part('processing', mill)}
		{@render part('retailing_marketing', market)}
		{@render part('consumption', town)}

		<g class="road">
			<path class="bridge" d="M622 520 q14 18 28 0 q14 18 28 0 M618 504 H682" />
			<path class="bed" d={ROAD} />
			<path class="surface" d={ROAD} />
			{#if flow}
				<path class="flow" d={ROAD} clip-path="url(#scene-flow)" />
			{/if}
		</g>
		<g class={['loop', chosen.has('waste_management') && 'chosen']}>
			<path d="M470 522 C470 560 458 590 446 612" />
			<path d="M384 642 C366 652 352 650 340 642 M340 642 l10 -2 M340 642 l4 9" />
		</g>

		{@render part('production', farm)}
		{@render part('distribution', truck)}
		{@render part('access', people)}
		{@render part('availability', baskets)}
		{@render part('waste_management', compost)}
		{@render part('distribution_trade', ship)}
	</svg>
</div>

<style>
	.scene {
		--ink: var(--foreground);
		--paper: var(--surface-tint);
		--line: color-mix(in srgb, var(--foreground) 42%, var(--paper));
		--faint: color-mix(in srgb, var(--foreground) 16%, var(--paper));
		--tint: var(--planner-accent, #ddcc77);
		container-type: inline-size;
		width: 100%;
		height: 100%;
		border-radius: 0.375rem;
		background: var(--paper);
	}

	svg {
		display: block;
		width: 100%;
		height: 100%;
		fill: none;
		stroke: var(--line);
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.land .far {
		fill: color-mix(in srgb, var(--foreground) 4%, var(--paper));
		stroke: var(--faint);
	}
	.land .near {
		fill: var(--paper);
		stroke: var(--faint);
	}
	.cloud,
	.tufts {
		stroke: var(--faint);
	}
	.tufts {
		stroke: color-mix(in srgb, var(--foreground) 26%, var(--paper));
	}

	.water path:first-child {
		fill: color-mix(in srgb, var(--brand-accent) 10%, var(--paper));
		stroke: var(--faint);
		transition: fill 300ms;
	}
	.water.chosen path:first-child {
		fill: color-mix(in srgb, var(--brand-accent) 28%, var(--paper));
		stroke: var(--line);
	}
	.ripple {
		stroke: var(--line);
	}

	.road .bed {
		stroke: var(--line);
		stroke-width: 15;
	}
	.road .surface {
		stroke: var(--paper);
		stroke-width: 12;
	}
	.road .flow {
		stroke: var(--ink);
		stroke-width: 3.2;
		stroke-dasharray: 1 15;
		animation: travel 1.6s linear infinite;
	}
	.loop {
		stroke-dasharray: 4 12;
		transition: stroke 300ms;
	}
	.loop.chosen {
		stroke: var(--ink);
		stroke-width: 2;
		animation: travel 2.4s linear infinite;
	}

	.part {
		outline: none;
	}
	.part :global(*) {
		transition:
			fill 300ms,
			stroke 300ms,
			opacity 300ms;
	}
	.part :global(.tint),
	.part :global(path),
	.part :global(circle) {
		fill: var(--paper);
	}
	.part :global(.bare) {
		fill: none;
	}
	.hit {
		fill: transparent !important;
		stroke: none;
	}
	.part.open {
		cursor: pointer;
		stroke: color-mix(in srgb, var(--foreground) 72%, var(--paper));
	}
	.part.chosen {
		stroke: var(--ink);
		stroke-width: 2;
	}
	.part.chosen :global(.tint) {
		fill: color-mix(in srgb, var(--tint) 78%, var(--paper));
	}
	.part.lit {
		stroke: var(--ink);
	}
	.part.lit:not(.chosen) :global(.tint) {
		fill: color-mix(in srgb, var(--tint) 34%, var(--paper));
	}
	.part:focus-visible .hit {
		stroke: var(--ink);
		stroke-width: 1.5;
		stroke-dasharray: 4 5;
	}

	/* What only shows once its part is in the plan. */
	.part :global(.smoke),
	.part :global(.rain),
	.part :global(.bolt) {
		opacity: 0;
	}
	.part.chosen :global(.smoke),
	.part.chosen :global(.rain),
	.part.chosen :global(.bolt),
	.part.lit :global(.bolt) {
		opacity: 1;
	}
	.part.chosen :global(.smoke) {
		animation: rise 4s ease-in-out infinite;
	}
	.part.chosen :global(.rain) {
		animation: fall 0.9s linear infinite;
	}
	.part :global(.rays) {
		animation: turn 80s linear infinite;
	}

	.pin circle {
		fill: var(--paper);
		stroke: var(--ink);
		stroke-width: 1.6;
	}
	.pin path {
		fill: none !important;
		stroke: var(--ink);
		stroke-width: 2;
	}
	.part.open:not(.chosen) .pin circle {
		animation: beckon 2.6s ease-in-out infinite;
	}
	.part.chosen .pin circle {
		fill: var(--tint);
	}

	.caption {
		fill: var(--ink);
		stroke: var(--paper);
		stroke-width: 5;
		paint-order: stroke;
		font-size: 23px;
		font-weight: 550;
		letter-spacing: 0.01em;
		pointer-events: none;
	}
	.part:not(.lit):not(.chosen) .caption {
		fill: color-mix(in srgb, var(--foreground) 62%, var(--paper));
		font-weight: 450;
	}

	.drift {
		animation: drift 70s ease-in-out infinite alternate;
	}
	.drift.slow {
		animation-duration: 110s;
		animation-direction: alternate-reverse;
	}

	/* Captions would be unreadably small on a phone; the list names the parts there. */
	@container (max-width: 560px) {
		.caption {
			display: none;
		}
	}

	@keyframes travel {
		to {
			stroke-dashoffset: -16;
		}
	}
	@keyframes drift {
		from {
			transform: translateX(-60px);
		}
		to {
			transform: translateX(90px);
		}
	}
	@keyframes turn {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes rise {
		0% {
			transform: translate(0, 4px);
			opacity: 0;
		}
		40% {
			opacity: 1;
		}
		100% {
			transform: translate(8px, -12px);
			opacity: 0;
		}
	}
	@keyframes fall {
		from {
			transform: translate(3px, -8px);
			opacity: 0;
		}
		50% {
			opacity: 1;
		}
		to {
			transform: translate(-3px, 8px);
			opacity: 0;
		}
	}
	@keyframes beckon {
		0%,
		100% {
			stroke-width: 1.6;
		}
		50% {
			stroke-width: 3.4;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.scene :global(*) {
			animation: none !important;
			transition: none !important;
		}
	}
</style>

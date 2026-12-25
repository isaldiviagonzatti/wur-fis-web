<!--
  FoodshedStage — the planner's picture: a foodshed as a small model world,
  drawn in one isometric view. The city is at its centre; fields, a farm, a
  mill, a market, a compost yard, roads and a lake port lie around it, inside
  the foodshed's boundary. The model starts as white paper, and whatever is put
  in the plan is painted in.

  What is not a thing rides as beads on a coloured band around the foodshed:
  long-term changes on the left, shocks above, outcomes on the right, and the
  ways to cope on the boundary itself, which they turn into a solid ring. Each
  band shows how far its group reaches.

  `labels`, `hints`: element id -> name, and -> one line shown while pointing at it.
  `selected`: element ids in the plan.
  `spotlight`: groups to bring forward ('activities', 'drivers', 'shocks',
    'resilience', 'outcomes'), or null for all. Everything stays clickable.
  `sheet`: the finished plan; beads that are not in it are left out.
  `hot`: element ids to highlight from outside. `badges`: element id -> a count.
  `dropTarget`: the element under something being dragged onto the picture.
  `onpick(id)`, `onhover(id | null)`.
  Each part is one button, `[data-part]`; a thing's drawing is `[data-art]`, a second way to
  press it. Popovers anchor to the `[data-anchor]` inside a `[data-part]`, which never moves.
-->
<script module>
	import { ELEMENT_ICONS } from '$lib/planner/element-icons.js';

	// The picture's own box; the ground, a road and a river are drawn beyond it,
	// so that they fill whatever room the page gives around it.
	const VIEW = [20, 14, 1372, 576];
	const CX = 720;
	const CY = 316;
	const RX = 440;
	const RY = 207;
	const R = 23;

	const round = (n) => Math.round(n * 10) / 10;
	const radians = (degrees) => (degrees * Math.PI) / 180;

	// --- The boundary and the bands around it (in the picture's own coordinates) ---

	// The boundary is an ellipse with a slow wobble, so that it reads as land, not as a plate.
	const wobble = (t) =>
		0.03 * Math.sin(3 * t + 0.6) + 0.02 * Math.sin(5 * t + 2.1) + 0.012 * Math.sin(2 * t + 4);
	// A point at `degrees` (0 = east, 90 = south) on the boundary pushed out by `out`
	// sideways and `up` vertically, the wobble fading by `fade`.
	function around(degrees, out = 0, fade = 1, up = out) {
		const t = radians(degrees);
		const f = 1 + wobble(t) * fade;
		return [round(CX + (RX + out) * f * Math.cos(t)), round(CY + (RY + up) * f * Math.sin(t))];
	}
	const onRing = (degrees, out = 0) => around(degrees, out);
	const onOrbit = (degrees) => around(degrees, 112, 0.4, 62);

	function line(point, from, to, step = 3) {
		const points = [];
		for (let a = from; a < to; a += step) points.push(point(a));
		points.push(point(to));
		return `M${points.map((p) => p.join(' ')).join(' L')}`;
	}
	const RING = `${line((a) => onRing(a), -90, 267)} Z`;

	const bead = (point, label) => (id, degrees) => {
		const [x, y] = point(degrees);
		return { id, x, y, degrees, label };
	};
	const GROUPS = [
		{
			id: 'drivers',
			title: 'Long-term changes',
			band: line(onOrbit, 157, 203),
			at: [onOrbit(203)[0] + 4, onOrbit(203)[1] - 44, 'middle'],
			tokens: [
				['production_supply', 199],
				['distribution_trade', 180],
				['consumption_demand', 161]
			].map((entry) => bead(onOrbit, 'left')(...entry))
		},
		{
			id: 'shocks',
			band: line(onOrbit, -92, -88),
			tokens: [{ ...bead(onOrbit, 'right')('disturbances', -90), oneLine: true }]
		},
		{
			id: 'outcomes',
			title: 'Outcomes',
			band: line(onOrbit, -52, 47),
			at: [onOrbit(-50)[0] + 8, onOrbit(-50)[1] - 44, 'middle'],
			tokens: [
				['availability', -50],
				['access', -35.5],
				['utilisation', -21],
				['stability', -6.5],
				['economic', 12],
				['social', 26.5],
				['environmental', 45]
			].map((entry) => bead(onOrbit, 'right')(...entry))
		},
		{
			id: 'resilience',
			title: 'Ways to cope',
			band: line((a) => onRing(a), 28, 152),
			at: [CX, onRing(90)[1] + 36, 'middle'],
			tokens: [
				['transformative', 150],
				['adaptive', 129],
				['absorptive', 110],
				['connectivity', 70],
				['redundancy', 51],
				['diversity', 30]
			].map((entry, i, all) => ({
				...bead((a) => onRing(a), 'below')(...entry),
				// The outermost two sit where the boundary is steep: their names lean away from it.
				lean: i === 0 ? -1 : i === all.length - 1 ? 1 : 0
			}))
		}
	];
	const RESILIENCE = GROUPS[3].tokens.map((token) => token.id);
	const SHOCK = GROUPS[1].tokens[0];

	// A dotted line between a bead on the outer band and the boundary.
	function reach(token, outward) {
		const [x, y] = onRing(token.degrees, 10);
		const length = Math.hypot(token.x - x, token.y - y);
		const k = (length - R - 6) / length;
		const far = [round(x + (token.x - x) * k), round(y + (token.y - y) * k)];
		return outward ? `M${x} ${y} L${far}` : `M${far} L${x} ${y}`;
	}
	const INFLOWS = GROUPS[0].tokens.map((token) => ({ id: token.id, d: reach(token, false) }));
	const OUTFLOWS = GROUPS[2].tokens.map((token) => ({ id: token.id, d: reach(token, true) }));
	const BOLTS = ['M-26 0 l-10 12 h10 l-10 14', 'M0 3 l-6 11 h10 l-6 12', 'M26 0 l10 12 h-10 l10 14'];

	// --- The model world: ground coordinates (x to the lower right, y to the lower left, z up) ---

	const KY = 0.47;
	const KZ = 1.25;
	const P = (x, y, z = 0) => [round(CX + x - y), round(CY + (x + y) * KY - z * KZ)];
	const under = (sx, sy) => [(sx - CX + (sy - CY) / KY) / 2, ((sy - CY) / KY - (sx - CX)) / 2];
	const poly = (...points) => `M${points.map((p) => p.join(' ')).join('L')}Z`;
	const solid = (m, ...faces) => ({ m, faces });

	/** A block: its left wall, right wall and top. */
	function box(m, x, y, w, d, h, z = 0) {
		return solid(
			m,
			['l', poly(P(x, y + d, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x, y + d, z))],
			['r', poly(P(x + w, y, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x + w, y, z))],
			['t', poly(P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h))]
		);
	}

	/** A pitched roof on a block, its ridge along x: the gable of the right wall, then the slope. */
	function roofX(m, wall, x, y, w, d, h, rise) {
		const ridge = y + d / 2;
		return [
			solid(wall, ['r', poly(P(x + w, y, h), P(x + w, y + d, h), P(x + w, ridge, h + rise))]),
			solid(m, [
				't',
				poly(P(x, y + d, h), P(x + w, y + d, h), P(x + w, ridge, h + rise), P(x, ridge, h + rise))
			])
		];
	}

	/** The same with its ridge along y: both slopes, and the gable of the left wall. */
	function roofY(m, wall, x, y, w, d, h, rise) {
		const ridge = x + w / 2;
		return [
			solid(m, [
				'l',
				poly(P(x, y, h), P(x, y + d, h), P(ridge, y + d, h + rise), P(ridge, y, h + rise))
			]),
			solid(wall, ['l', poly(P(x, y + d, h), P(x + w, y + d, h), P(ridge, y + d, h + rise))]),
			solid(m, [
				'r',
				poly(P(x + w, y, h), P(x + w, y + d, h), P(ridge, y + d, h + rise), P(ridge, y, h + rise))
			])
		];
	}

	/** Rows of windows on the two visible walls of a block; every fifth one has its light on. */
	function windowsOf(x, y, w, d, h, seed = 0) {
		const dark = [];
		const lit = [];
		const floors = Math.floor((h - 6) / 10);
		let n = seed;
		for (let floor = 0; floor < floors; floor++) {
			const z = 5 + floor * 10;
			for (let c = 0; c < 3; c++) {
				const u = 3.5 + c * ((w - 7) / 3) + 1;
				const v = 3.5 + c * ((d - 7) / 3) + 1;
				const size = (w - 7) / 3 - 2;
				const left = poly(
					P(x + u, y + d, z + 5),
					P(x + u + size, y + d, z + 5),
					P(x + u + size, y + d, z),
					P(x + u, y + d, z)
				);
				const right = poly(
					P(x + w, y + v, z + 5),
					P(x + w, y + v + size, z + 5),
					P(x + w, y + v + size, z),
					P(x + w, y + v, z)
				);
				(n++ % 5 === 2 ? lit : dark).push(left);
				(n++ % 5 === 2 ? lit : dark).push(right);
			}
		}
		return [solid('glass', ['win', dark.join('')], ['lamp', lit.join('')])];
	}

	/** A field on the ground with its rows. */
	function plot(m, x, y, w, d, rows = 5, alongX = true, z = 0) {
		const marks = [];
		for (let i = 1; i < rows; i++) {
			const t = i / rows;
			marks.push(
				alongX
					? `M${P(x, y + d * t).join(' ')}L${P(x + w, y + d * t).join(' ')}`
					: `M${P(x + w * t, y).join(' ')}L${P(x + w * t, y + d).join(' ')}`
			);
		}
		return solid(
			m,
			['t', poly(P(x, y, z), P(x + w, y, z), P(x + w, y + d, z), P(x, y + d, z))],
			['row', marks.join('')]
		);
	}

	/** A round tree or a conifer standing at a ground point. */
	function tree(x, y, size = 1, conifer = false) {
		const [cx, cy] = P(x, y);
		const s = size;
		return {
			shade: [cx + 4 * s, cy, 8 * s, 3 * s],
			trunk: `M${cx} ${cy}V${round(cy - 8 * s)}`,
			crown: conifer
				? `M${cx} ${round(cy - 30 * s)}L${round(cx + 9 * s)} ${round(cy - 6 * s)}H${round(cx - 9 * s)}Z`
				: `M${round(cx - 9 * s)} ${round(cy - 15 * s)}a${9 * s} ${9 * s} 0 1 0 ${18 * s} 0a${9 * s} ${9 * s} 0 1 0 ${-18 * s} 0`,
			light: conifer
				? `M${cx} ${round(cy - 30 * s)}L${cx} ${round(cy - 6 * s)}H${round(cx - 9 * s)}Z`
				: `M${round(cx - 7 * s)} ${round(cy - 17 * s)}a${5.5 * s} ${5.5 * s} 0 1 0 ${11 * s} 0a${5.5 * s} ${5.5 * s} 0 1 0 ${-11 * s} 0`
		};
	}

	// A cell of the patchwork of fields around the city: [x sign, y sign, column, row].
	const CELL = 58;
	const cell = (sx, sy, a, b) => [sx > 0 ? a : -a - CELL, sy > 0 ? b : -b - CELL];
	const fieldAt = (m, sx, sy, a, b, rows, alongX) => plot(m, ...cell(sx, sy, a, b), CELL, CELL, rows, alongX);
	// Two narrow fields sharing one cell.
	function halves(m1, m2, sx, sy, a, b, alongX) {
		const [x, y] = cell(sx, sy, a, b);
		return alongX
			? [plot(m1, x, y, CELL, 26, 3, true), plot(m2, x, y + 32, CELL, 26, 3, true)]
			: [plot(m1, x, y, 26, CELL, 3, false), plot(m2, x + 32, y, 26, CELL, 3, false)];
	}
	function orchard(sx, sy, a, b) {
		const [x, y] = cell(sx, sy, a, b);
		const dots = [];
		for (let i = 0; i < 4; i++) {
			for (let j = 0; j < 4; j++) {
				const [cx, cy] = P(x + 9 + i * 13.5, y + 9 + j * 13.5, 4);
				dots.push(`M${round(cx - 4.5)} ${cy}a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0`);
			}
		}
		return [plot('green', x, y, CELL, CELL, 1), solid('leaf', ['r', dots.join('')])];
	}
	// A copse in a cell, its trees between `lo` and `hi` of it, so that no crown hides a field.
	const woods = (sx, sy, a, b, seed, lo = 22, hi = 54) => {
		const [x, y] = cell(sx, sy, a, b);
		return [
			[0.45, 0.05, 0.85],
			[0.05, 0.5, 0.95],
			[0.55, 0.5, 0.8],
			[1, 0.35, 0.9],
			[0.4, 1, 0.95],
			[0.95, 0.9, 0.75]
		].map(([u, v, size], i) =>
			tree(x + lo + u * (hi - lo), y + lo + v * (hi - lo), size, (i + seed) % 3 === 1)
		);
	};

	// The farm: fields all around the city, and a barn with a silo on the road in.
	const FIELDS = [
		fieldAt('wheat', -1, -1, 166, 84, 5, true),
		fieldAt('green', -1, 1, 84, 84, 5, false),
		...halves('wheat', 'olive', -1, 1, 150, 84, true),
		fieldAt('olive', -1, 1, 84, 150, 5, true),
		fieldAt('wheat', 1, -1, 84, 84, 5, true),
		...orchard(1, -1, 84, 150),
		fieldAt('green', 1, -1, 150, 84, 5, false),
		fieldAt('wheat', 1, 1, 150, 84, 5, true),
		fieldAt('olive', 1, 1, 84, 150, 5, false)
	];
	const BALES = [
		[-212, -120],
		[-196, -104],
		[-180, -128]
	].map(([x, y]) => box('wheat', x, y, 7, 5, 5));
	const BARN = [
		box('terra', -212, 16, 56, 36, 22),
		solid('cream', [
			'l',
			poly(P(-192, 52, 15), P(-176, 52, 15), P(-176, 52, 0), P(-192, 52, 0))
		]),
		...roofX('cream', 'terra', -212, 16, 56, 36, 22, 16)
	];
	const SILO = (() => {
		const [x, y] = P(-232, 58);
		const top = y - 40 * KZ;
		return {
			body: `M${x - 11} ${top}V${y}a11 5.2 0 0 0 22 0V${top}Z`,
			dark: `M${x + 3} ${top}V${round(y + 5)}a11 5.2 0 0 0 8 -5V${top}Z`,
			cap: `M${x - 11} ${top}a11 9 0 0 1 22 0a11 5.2 0 0 1 -22 0Z`
		};
	})();

	// The city: sixteen blocks either side of the two roads, tallest in the middle.
	const BLOCK = 24;
	const STREETS = [-62, -34, 10, 38];
	const HEIGHTS = [
		[20, 32, 38, 0],
		[28, 56, 72, 34],
		[36, 64, 50, 28],
		[0, 30, 26, 0]
	];
	const WALLS = [
		['cream', 'blush', 'cream', 'cream'],
		['steel', 'cream', 'steel', 'cream'],
		['cream', 'blush', 'cream', 'steel'],
		['cream', 'cream', 'blush', 'cream']
	];
	const CITY = [];
	for (let depth = 0; depth <= 6; depth++) {
		for (let j = 0; j < 4; j++) {
			const i = depth - j;
			if (i < 0 || i > 3) continue;
			const [x, y, h] = [STREETS[i], STREETS[j], HEIGHTS[j][i]];
			const wall = WALLS[j][i];
			if (h) {
				CITY.push(box(wall, x, y, BLOCK, BLOCK, h), ...windowsOf(x, y, BLOCK, BLOCK, h, i + j));
				if (h > 45) CITY.push(box(wall, x + 6, y + 6, 12, 12, 6, h));
				else if (h > 30) CITY.push(plot('green', x + 4, y + 4, 16, 16, 1, true, h));
			} else if (i === 0) {
				CITY.push(plot('green', x, y, BLOCK, BLOCK, 1));
			} else {
				CITY.push(box('cream', x, y, BLOCK, BLOCK, 13), ...roofX('terra', 'cream', x, y, BLOCK, BLOCK, 13, 10));
			}
		}
	}
	const PARK = [tree(-56, 44, 0.75), tree(-46, 54, 0.6, true)];

	// The mill: a hall under two pitched roofs, and a chimney.
	const MILL = [
		box('steel', 12, -226, 60, 40, 22),
		...roofY('slate', 'steel', 12, -226, 30, 40, 22, 12),
		...roofY('slate', 'steel', 42, -226, 30, 40, 22, 12),
		solid('glass', [
			'win',
			[20, 34, 50, 64]
				.map((u) => poly(P(u - 4, -186, 14), P(u + 4, -186, 14), P(u + 4, -186, 6), P(u - 4, -186, 6)))
				.join('')
		]),
		box('terra', 60, -180, 8, 8, 58)
	];
	const SMOKE = [
		[P(64, -176, 66), 5],
		[P(64, -176, 76), 7],
		[P(64, -176, 89), 9]
	];

	// The market: two stalls under striped awnings, with crates of produce.
	function stall(m, x, y) {
		const stripes = [0, 2, 4].map((k) =>
			poly(P(x + 20, y - 1 + k * 4, 15), P(x + 20, y + 3 + k * 4, 15), P(x + 9, y + 3 + k * 4, 23), P(x + 9, y - 1 + k * 4, 23))
		);
		return [
			box('wood', x, y + 2, 18, 16, 8),
			solid('post', ['row', `M${P(x, y + 19).join(' ')}V${P(x, y + 19, 15)[1]}M${P(x + 19, y + 19).join(' ')}V${P(x + 19, y + 19, 15)[1]}M${P(x + 19, y).join(' ')}V${P(x + 19, y, 15)[1]}`]),
			...roofY(m, m, x - 2, y - 1, 22, 22, 15, 8),
			solid('cream', ['t', stripes.join('')])
		];
	}
	const MARKET = [
		...stall('terra', 82, 16),
		...stall('teal', 112, 16),
		box('green', 104, 44, 7, 7, 5),
		box('wheat', 86, 46, 7, 7, 5)
	];

	// The compost yard: three bays, each with its heap, and something growing from the last.
	const COMPOST = [-72, -50, -28].flatMap((x, i) => {
		const [cx, cy] = P(x + 9, 131, 6);
		const rise = [15, 11, 7][i];
		return [
			box('wood', x, 120, 18, 20, 6),
			solid('soil', ['r', `M${cx - 9} ${cy}a9 ${rise} 0 0 1 18 0a9 4.2 0 0 1 -18 0Z`])
		];
	});
	const SPROUT = (() => {
		const [x, y] = P(-19, 131, 13);
		return `M${x} ${y}v-10M${x} ${y - 9}q-7 -1 -8 -8q7 0 8 8M${x} ${y - 7}q7 -1 8 -8q-7 0 -8 8`;
	})();

	// What moves goods: a truck on the road from the farm, and a boat on the lake.
	const TRUCK = [box('cream', -170, -6, 22, 12, 12, 3), box('terra', -147, -6, 9, 12, 9, 3)];
	const WHEELS = [P(-164, 6, 2), P(-144, 6, 2)];
	const TRUCK_RUN = P(-74, 0).map((v, i) => round(v - P(-138, 0)[i]));
	const BOAT = [
		box('hull', 184, -3, 42, 14, 5),
		box('terra', 188, -1, 10, 10, 7, 5),
		box('wheat', 199, -1, 10, 10, 7, 5),
		box('cream', 213, 0, 9, 8, 11, 5)
	];
	const BOAT_RUN = P(244, 0).map((v, i) => round(v - P(184, 0)[i]));

	// The ground: two roads through the city, a lake at the end of one, a river out of it.
	const strip = (x0, y0, x1, y1) => poly(P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1));
	const ROADS = [strip(-175, -7, 152, 7), strip(-7, -186, 7, 150)];
	const ROAD_OUT = strip(-1400, -7, -175, 7);
	const LAKE = (() => {
		const points = [];
		for (let a = 0; a < 360; a += 12) {
			const t = radians(a);
			const f = 1 + 0.06 * Math.sin(3 * t + 1);
			points.push(P(234 + 86 * f * Math.cos(t), 4 + 42 * f * Math.sin(t)).join(' '));
		}
		return `M${points.join('L')}Z`;
	})();
	const RIVER = 'M1004 452 C1040 468 1058 498 1070 536 S1098 650 1160 820';
	const RIPPLES = [
		[262, -16],
		[286, 18],
		[214, 28]
	]
		.map(([x, y]) => `M${P(x, y).join(' ')}q6 -3 12 0t12 0`)
		.join('');
	const PIER = plot('wood', 150, -5, 14, 10, 1);
	// Food travels along the road of a chosen thing; `inward` ones run towards the city.
	const lane = (from, to) => `M${P(...from).join(' ')}L${P(...to).join(' ')}`;
	const LANES = [
		{ id: 'production', d: lane([-156, 0], [-66, 0]) },
		{ id: 'processing', d: lane([0, -184], [0, -66]) },
		{ id: 'retailing_marketing', d: lane([66, 0], [112, 0]) },
		{ id: 'distribution', d: lane([112, 0], [152, 0]) },
		{ id: 'waste_management', d: lane([0, 66], [0, 142]) }
	];

	const WOODS = [
		...woods(-1, -1, 150, 150, 0, 4, 34),
		...woods(-1, 1, 150, 150, 1),
		...woods(1, 1, 150, 150, 2),
		...woods(1, -1, 150, 150, 0, 14, 42)
	];
	// A few trees beyond the foodshed: [x, y, size, conifer], in the picture's own coordinates.
	const WILD = [
		[330, 84, 1, false],
		[352, 96, 0.8, true],
		[1250, 560, 1, false],
		[1276, 548, 0.8, true],
		[96, 470, 0.9, true],
		[250, 548, 0.9, false],
		[1340, 60, 0.9, false],
		[560, 44, 0.8, true]
	].map(([sx, sy, size, conifer]) => tree(...under(sx, sy), size, conifer));

	// Where each thing's name tag sits.
	const THINGS = [
		{ id: 'production', tag: [440, 296], pin: [500, 268] },
		{ id: 'processing', tag: [786, 206], pin: [932, 240] },
		{ id: 'distribution', tag: [884, 368], pin: [896, 402] },
		{ id: 'retailing_marketing', tag: [694, 424], pin: [792, 392] },
		{ id: 'consumption', tag: [636, 190], pin: [721, 236] },
		{ id: 'waste_management', tag: [470, 410], pin: [548, 372] }
	];

	// The width of a name set in Inter at 16px, near enough to size the plate behind it.
	function widthOf(text) {
		let em = 0;
		for (const ch of text) {
			if ("iljI.,' ".includes(ch)) em += 0.27;
			else if ('frt'.includes(ch)) em += 0.37;
			else if ('mw'.includes(ch)) em += 0.86;
			else em += ch >= 'A' && ch <= 'Z' ? 0.68 : 0.59;
		}
		return em * 16.6;
	}

	/** A plate's box around its mark, and the stem from it to the thing. */
	function plateOf(spec, text) {
		const w = Math.round(Math.max(...text.map(widthOf)) + 46);
		const h = text.length > 1 ? 48 : 30;
		const [x, y] = [spec.tag[0] - 15, spec.tag[1] - h / 2];
		const [px, py] = spec.pin;
		const from = [Math.min(Math.max(px, x + 14), x + w - 14), py > y + h / 2 ? y + h : y];
		return { w, h, stem: `M${from.join(' ')}L${px} ${py}` };
	}

	export const STAGE_PARTS = [
		...THINGS.map((thing) => thing.id),
		...GROUPS.flatMap((group) => group.tokens.map((token) => token.id))
	];

	// A step moves the view a little towards what it is about: [zoom, right, down].
	const CAMERAS = { activities: [1.03, 0, 2] };

	/** A label on one line, or split in two near its middle when it is long. */
	function lines(label, oneLine) {
		if (oneLine || label.length < 15 || !label.includes(' ')) return [label];
		let cut = -1;
		for (let i = 0; i < label.length; i++) {
			if (label[i] !== ' ') continue;
			if (cut < 0 || Math.abs(i - label.length / 2) < Math.abs(cut - label.length / 2)) cut = i;
		}
		return [label.slice(0, cut), label.slice(cut + 1)];
	}
</script>

<script>
	let {
		labels = {},
		hints = {},
		selected = [],
		spotlight = null,
		sheet = false,
		hot = [],
		badges = {},
		dropTarget = null,
		onpick = () => {},
		onhover = () => {}
	} = $props();

	let root;
	let hovered = $state(null);
	// The hint of the thing pointed at, placed under its name (or above, low in the picture).
	let tip = $state.raw(null);

	const chosen = $derived(new Set(selected));
	const lit = $derived(new Set([...hot, hovered, dropTarget].filter(Boolean)));
	const bright = $derived(spotlight ? new Set(spotlight) : null);
	const cope = $derived(RESILIENCE.filter((id) => chosen.has(id)).length);
	const camera = $derived.by(() => {
		const [zoom, right, down] = (spotlight?.length === 1 && CAMERAS[spotlight[0]]) || [1, 0, 0];
		return `translate(${round(CX * (1 - zoom) + right)}px, ${round(CY * (1 - zoom) + down)}px) scale(${zoom})`;
	});

	const name = (id) => labels[id] ?? id.replaceAll('_', ' ');
	const dim = (group) => bright !== null && !bright.has(group);

	function point(id, node = id && root?.querySelector(`[data-part="${id}"]`)) {
		hovered = id;
		onhover(id);
		if (!id || !hints[id] || !node || !root) return (tip = null);
		const box = (node.querySelector('[data-anchor]') ?? node).getBoundingClientRect();
		const frame = root.getBoundingClientRect();
		const low = box.bottom - frame.top > frame.height * 0.74;
		tip = {
			text: hints[id],
			left: Math.min(Math.max(box.left + box.width / 2 - frame.left, 140), frame.width - 140),
			top: low ? box.top - frame.top - 10 : box.bottom - frame.top + 10,
			above: low
		};
	}

	function pick(id) {
		tip = null;
		onpick(id);
	}

	function press(event, id) {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		event.preventDefault();
		pick(id);
	}
</script>

{#snippet solids(list)}
	{#each list as part, index (index)}
		<g class="m-{part.m}" style:--i={index}>
			{#each part.faces as [face, d] (face)}
				<path class={face} {d} />
			{/each}
		</g>
	{/each}
{/snippet}

{#snippet grove(list)}
	{#each list as item, index (index)}
		<ellipse class="shadow" cx={item.shade[0]} cy={item.shade[1]} rx={item.shade[2]} ry={item.shade[3]} />
		<path class="trunk" d={item.trunk} />
		<path class="crown" d={item.crown} />
		<path class="crown-light" d={item.light} />
	{/each}
{/snippet}

{#snippet badge(id, x, y)}
	{#if badges[id]}
		<g class="badge" transform="translate({x} {y})">
			<circle r="10" />
			<text y="0.5">{badges[id]}</text>
		</g>
	{/if}
{/snippet}

{#snippet button(id, kind, body)}
	<g
		class={[kind, chosen.has(id) && 'chosen', lit.has(id) && 'lit', dropTarget === id && 'drop']}
		data-part={id}
		role="button"
		tabindex="0"
		aria-label={name(id)}
		aria-pressed={chosen.has(id)}
		onclick={() => pick(id)}
		onkeydown={(event) => press(event, id)}
		onpointerenter={(event) => point(id, event.currentTarget)}
		onpointerleave={() => point(null)}
		onfocus={(event) => point(id, event.currentTarget)}
		onblur={() => point(null)}
	>
		{@render body()}
	</g>
{/snippet}

<!-- A thing's drawing: a second way to press its button, which is its name plate. -->
{#snippet thing(id, art)}
	<g
		class={['thing', chosen.has(id) && 'chosen', lit.has(id) && 'lit']}
		data-art={id}
		role="presentation"
		onclick={() => pick(id)}
		onpointerenter={() => point(id)}
		onpointerleave={() => point(null)}
	>
		{@render art()}
	</g>
{/snippet}

<!-- The name plates are drawn above everything in the foodshed. -->
{#snippet tag(spec)}
	{@const text = lines(name(spec.id), false)}
	{@const plate = plateOf(spec, text)}
	{#snippet body()}
		<path class="stem" d={plate.stem} />
		<circle class="pin" cx={spec.pin[0]} cy={spec.pin[1]} r="3" />
		<g class="tag" data-anchor transform="translate({spec.tag[0]} {spec.tag[1]})">
			<rect class="plate" x="-15" y={-plate.h / 2} width={plate.w} height={plate.h} rx="15" />
			<circle class="mark" r="9" />
			<path class="sign" d={chosen.has(spec.id) ? 'M-4 0 l3 3.4 l5.4 -6.8' : 'M-4 0 h8 M0 -4 v8'} />
			{#each text as row, i (i)}
				<text x="16" y={(i - (text.length - 1) / 2) * 18 + 0.5}>{row}</text>
			{/each}
			{@render badge(spec.id, plate.w - 19, -plate.h / 2 + 2)}
		</g>
	{/snippet}
	{#if !sheet || chosen.has(spec.id)}
		{@render button(spec.id, 'label', body)}
	{/if}
{/snippet}

{#snippet token(spec)}
	{@const Icon = ELEMENT_ICONS[spec.id]}
	{@const text = lines(name(spec.id), spec.oneLine)}
	{#snippet body()}
		<g transform="translate({spec.x} {spec.y})">
			<circle class="disc" data-anchor r={R} />
			{#if Icon}
				<Icon x="-11" y="-11" size="22" strokeWidth="1.9" aria-hidden="true" />
			{/if}
			{#if spec.label === 'below'}
				{#each text as row, i (i)}
					<text
						class="label"
						x={(spec.lean ?? 0) * -16}
						y={R + 20 + i * 19}
						text-anchor={['end', 'middle', 'start'][(spec.lean ?? 0) + 1]}>{row}</text
					>
				{/each}
			{:else}
				{#each text as row, i (i)}
					<text
						class="label"
						x={spec.label === 'left' ? -(R + 11) : R + 11}
						y={(i - (text.length - 1) / 2) * 19 + 0.5}
						text-anchor={spec.label === 'left' ? 'end' : 'start'}>{row}</text
					>
				{/each}
			{/if}
			{@render badge(spec.id, 17, -18)}
		</g>
	{/snippet}
	{#if !sheet || chosen.has(spec.id)}
		{@render button(spec.id, 'token', body)}
	{/if}
{/snippet}

{#snippet farm()}
	{@render solids(FIELDS)}
	{@render solids(BALES)}
	{@render solids(BARN)}
	<g class="m-cream">
		<path class="l" d={SILO.body} />
		<path class="r" d={SILO.dark} />
		<path class="t" d={SILO.cap} />
	</g>
{/snippet}

{#snippet mill()}
	{@render solids(MILL)}
	<g class="smoke">
		{#each SMOKE as [[x, y], r] (r)}
			<circle cx={x} cy={y} {r} />
		{/each}
	</g>
{/snippet}

{#snippet city()}
	{@render solids(CITY)}
	<g class="park">{@render grove(PARK)}</g>
{/snippet}

{#snippet market()}
	{@render solids(MARKET)}
{/snippet}

{#snippet compost()}
	{@render solids(COMPOST)}
	<path class="sprout" d={SPROUT} />
{/snippet}

{#snippet transport()}
	{@render solids([PIER])}
	<g class="truck" style:--run="{TRUCK_RUN[0]}px {TRUCK_RUN[1]}px">
		{@render solids(TRUCK)}
		{#each WHEELS as [x, y] (x)}
			<ellipse class="wheel" cx={x} cy={y} rx="3.4" ry="3.8" />
		{/each}
	</g>
	<g class="boat" style:--run="{BOAT_RUN[0]}px {BOAT_RUN[1]}px">
		{@render solids(BOAT)}
	</g>
{/snippet}

<div class="stage" bind:this={root}>
	<svg
		viewBox={VIEW.join(' ')}
		preserveAspectRatio="xMidYMid meet"
		role="group"
		aria-label="A foodshed and what shapes it"
		data-spotlight={spotlight ? spotlight.join(' ') : 'all'}
	>
		<defs>
			<clipPath id="stage-world"><path d={RING} /></clipPath>
		</defs>

		<g class="camera" style:transform={camera}>
			<!-- The land beyond the foodshed, which runs off the page. -->
			<g class="beyond" aria-hidden="true">
				<path class="road" d={ROAD_OUT} />
				<path class="river" d={RIVER} />
				{@render grove(WILD)}
			</g>

			<!-- The bands the beads ride on, and what passes between them and the foodshed. -->
			{#each GROUPS as group (group.id)}
				{@const any = group.tokens.some((spec) => chosen.has(spec.id))}
				{#if !sheet || any}
					<path class={['band', dim(group.id) && 'dim']} data-group={group.id} d={group.band} />
				{/if}
			{/each}
			<g class={['flows', dim('drivers') && 'dim']} data-group="drivers">
				{#each INFLOWS as flow (flow.id)}
					{#if !sheet || chosen.has(flow.id)}
						<path class={['reach', chosen.has(flow.id) && 'on']} d={flow.d} />
					{/if}
				{/each}
			</g>
			<g class={['flows', dim('outcomes') && 'dim']} data-group="outcomes">
				{#each OUTFLOWS as flow (flow.id)}
					{#if !sheet || chosen.has(flow.id)}
						<path class={['reach', chosen.has(flow.id) && 'on']} d={flow.d} />
					{/if}
				{/each}
			</g>
			{#if !sheet || chosen.has('disturbances')}
				<g
					class={['bolts', chosen.has('disturbances') && 'on', dim('shocks') && 'dim']}
					transform="translate({SHOCK.x} {SHOCK.y + R + 5})"
				>
					{#each BOLTS as d (d)}
						<path {d} pathLength="1" />
					{/each}
				</g>
			{/if}

			<!-- The foodshed. -->
			<g class={['world', dim('activities') && 'dim']}>
				<path class="ground" d={RING} />
				<g clip-path="url(#stage-world)">
					<g class="scenery">
						<path class="road" d={ROAD_OUT} />
						{#each ROADS as d (d)}
							<path class="road" {d} />
						{/each}
						<path class="river" d={RIVER} />
						<path class="lake" d={LAKE} />
						<path class="ripple" d={RIPPLES} />
						{#each LANES as path (path.id)}
							{#if chosen.has(path.id)}
								<path class="travel" d={path.d} />
							{/if}
						{/each}
					</g>
					<g class="things">
						{@render thing('production', farm)}
						{@render thing('processing', mill)}
						{@render thing('consumption', city)}
						{@render thing('waste_management', compost)}
						{@render thing('retailing_marketing', market)}
						{@render thing('distribution', transport)}
					</g>
					<g class="scenery">{@render grove(WOODS)}</g>
				</g>
				<path class="ring" d={RING} />
				<path
					class="shield"
					d={RING}
					pathLength="6"
					stroke-dasharray="{cope} {6 - cope}"
					stroke-dashoffset={cope / 2}
				/>
				<g class="tags">
					{#each THINGS as spec (spec.id)}
						{@render tag(spec)}
					{/each}
				</g>
			</g>

			<!-- What is not a thing. -->
			{#each GROUPS as group (group.id)}
				{@const any = group.tokens.some((spec) => chosen.has(spec.id))}
				<g class={['group', dim(group.id) && 'dim']} data-group={group.id}>
					{#if group.title && (!sheet || any)}
						<text class="title" x={group.at[0]} y={group.at[1]} text-anchor={group.at[2]}
							>{group.title}</text
						>
					{/if}
					{#each group.tokens as spec (spec.id)}
						{@render token(spec)}
					{/each}
				</g>
			{/each}
		</g>
	</svg>

	{#if tip}
		<p class={['tip', tip.above && 'above']} style:left="{tip.left}px" style:top="{tip.top}px">
			{tip.text}
		</p>
	{/if}
</div>

<style>
	.stage {
		--ink: var(--world-ink, #243c4c);
		--line: var(--world-line, #4f6878);
		--faint: var(--world-faint, #a3b4ba);
		--land: var(--world-land, #f4f7ee);
		--page: var(--world-bg, #e3ebe8);
		--gold: var(--world-gold, #e5bd45);
		--terra: var(--world-terra, #d9694a);
		--teal: var(--world-teal, #2f8f9d);
		--plum: var(--world-plum, #77598f);
		--green: var(--world-green, #6e9a5b);
		/* The model before it is painted: white paper with a soft shade. */
		--paper-t: #fdfefc;
		--paper-l: #eef2ee;
		--paper-r: #dfe6e2;
		--paper-line: #b3c1c2;
		--ease: cubic-bezier(0.2, 0.7, 0.2, 1);
		position: relative;
		width: 100%;
		height: 100%;
	}

	svg {
		display: block;
		width: 100%;
		height: 100%;
		/* The land beyond the picture's box fills the page around it. */
		overflow: visible;
		fill: none;
		stroke: var(--line);
		stroke-width: 1.5;
		stroke-linecap: round;
		stroke-linejoin: round;
		font-family: inherit;
	}

	text {
		stroke: none;
		dominant-baseline: middle;
		pointer-events: none;
	}

	.camera {
		transition: transform 700ms var(--ease);
	}

	.dim {
		opacity: 0.5;
	}
	.world.dim {
		opacity: 0.72;
	}
	.group,
	.band,
	.flows,
	.bolts,
	.world {
		transition: opacity 250ms var(--ease);
	}

	/* Each group has its colour. */
	[data-group='drivers'] {
		--hue: var(--terra);
		--on-hue: #fff;
	}
	[data-group='shocks'] {
		--hue: var(--plum);
		--on-hue: #fff;
	}
	[data-group='outcomes'] {
		--hue: var(--teal);
		--on-hue: #fff;
	}
	[data-group='resilience'] {
		--hue: var(--gold);
		--on-hue: var(--ink);
	}
	.bolts {
		--hue: var(--plum);
	}

	/* The ground, in and beyond the foodshed. */
	.beyond {
		pointer-events: none;
		opacity: 0.55;
	}
	.scenery {
		pointer-events: none;
	}
	.ground {
		fill: var(--land);
		stroke: none;
	}
	.road {
		fill: #dfe5dc;
		stroke: none;
	}
	.lake {
		fill: var(--world-water, #a9cdd6);
		stroke: #8fbac6;
		stroke-width: 1;
	}
	.ripple {
		stroke: #fff;
		stroke-width: 1.4;
		opacity: 0.8;
	}
	.river {
		stroke: var(--world-water, #a9cdd6);
		stroke-width: 20;
	}
	.travel {
		stroke: var(--ink);
		stroke-width: 2.6;
		stroke-dasharray: 1 11;
		animation: travel 1.6s linear infinite;
	}
	.shadow {
		fill: rgb(36 60 76 / 0.1);
		stroke: none;
	}
	.trunk {
		stroke: #8a775c;
		stroke-width: 2;
	}
	.crown {
		fill: #86b08a;
		stroke: none;
	}
	.crown-light {
		fill: #a6c8a3;
		stroke: none;
	}
	.ring {
		stroke: var(--line);
		stroke-dasharray: 2 8;
		stroke-width: 2;
	}
	.shield {
		stroke: #cf9f24;
		stroke-width: 5;
		stroke-linecap: butt;
		transition:
			stroke-dasharray 500ms var(--ease),
			stroke-dashoffset 500ms var(--ease);
	}

	/* The paints. */
	.stage :global(.m-cream) {
		--t: #fdf7e8;
		--l: #f1e4c9;
		--r: #dccba9;
	}
	.stage :global(.m-blush) {
		--t: #f8ddd0;
		--l: #f0c4b2;
		--r: #dba892;
	}
	.stage :global(.m-terra) {
		--t: #ec8b6d;
		--l: #d9694a;
		--r: #b8503a;
	}
	.stage :global(.m-teal) {
		--t: #62b3be;
		--l: #3f97a5;
		--r: #2f7f8c;
	}
	.stage :global(.m-steel) {
		--t: #e9f0f2;
		--l: #cfdce1;
		--r: #b3c6ce;
	}
	.stage :global(.m-slate) {
		--t: #7f9aa8;
		--l: #8aa3b0;
		--r: #5b7888;
	}
	.stage :global(.m-wood) {
		--t: #e6cb9f;
		--l: #d1b07e;
		--r: #b69460;
	}
	.stage :global(.m-soil) {
		--t: #9c8663;
		--l: #86714f;
		--r: #7d694b;
	}
	.stage :global(.m-hull) {
		--t: #6f8797;
		--l: #5b7284;
		--r: #4a6072;
	}
	.stage :global(.m-wheat) {
		--t: #efcd62;
		--l: #e5bd45;
		--r: #c99a2e;
	}
	.stage :global(.m-green) {
		--t: #a8cb8a;
		--l: #8fb573;
		--r: #6e9a5b;
	}
	.stage :global(.m-olive) {
		--t: #cdd383;
		--l: #b9c26a;
		--r: #9ca653;
	}
	.stage :global(.m-leaf) {
		--t: #86b08a;
		--l: #86b08a;
		--r: #6e9a5b;
	}
	.stage :global(.m-glass) {
		--t: #6c8494;
		--l: #6c8494;
		--r: #6c8494;
	}
	.stage :global(.m-post) {
		--r: #8a775c;
	}

	/* Things: paper until they are in the plan, then painted, one piece after another. */
	[data-part],
	[data-art] {
		cursor: pointer;
		outline: none;
	}
	.thing {
		--paint: 0%;
		stroke: none;
	}
	.thing.lit {
		--paint: 45%;
	}
	.thing.chosen {
		--paint: 100%;
	}
	.thing :global(path) {
		stroke: color-mix(in srgb, var(--r) var(--paint), var(--paper-line));
		stroke-width: 0.8;
		transition:
			fill 320ms var(--ease) calc(var(--i, 0) * 18ms),
			stroke 320ms var(--ease) calc(var(--i, 0) * 18ms);
	}
	.thing :global(.t) {
		fill: color-mix(in srgb, var(--t) var(--paint), var(--paper-t));
	}
	.thing :global(.l) {
		fill: color-mix(in srgb, var(--l) var(--paint), var(--paper-l));
	}
	.thing :global(.r) {
		fill: color-mix(in srgb, var(--r) var(--paint), var(--paper-r));
	}
	.thing :global(.row) {
		fill: none;
		stroke-width: 1.1;
	}
	.thing :global(.win) {
		fill: color-mix(in srgb, var(--t) var(--paint), #cdd8d6);
		stroke: none;
	}
	.thing :global(.lamp) {
		fill: color-mix(in srgb, #f6cf52 var(--paint), #cdd8d6);
		stroke: none;
	}
	.thing .wheel {
		fill: color-mix(in srgb, var(--ink) var(--paint), var(--paper-line));
		stroke: none;
	}
	.thing .sprout {
		fill: color-mix(in srgb, #8fb573 var(--paint), var(--paper-l));
		stroke: color-mix(in srgb, #4f7a4a var(--paint), var(--paper-line));
		stroke-width: 1.2;
	}
	.thing .park {
		opacity: calc(0.35 + 0.65 * var(--paint) / 100%);
	}
	.thing .smoke {
		fill: #fff;
		stroke: var(--paper-line);
		stroke-width: 0.8;
		opacity: 0;
	}
	.thing.chosen .smoke {
		animation: rise 4.5s ease-in-out infinite;
	}
	/* The truck brings in the harvest; the boat plies the lake. */
	.thing.chosen .truck {
		animation: drive 7s linear infinite;
	}
	.thing.chosen .boat {
		animation: ply 9s ease-in-out infinite alternate;
	}

	/* Name tags. */
	.label .stem {
		stroke: var(--ink);
		stroke-width: 1.5;
	}
	.label .pin {
		fill: var(--ink);
		stroke: var(--paper-t);
		stroke-width: 1.5;
	}
	.tag .plate {
		fill: var(--paper-t);
		stroke: var(--ink);
		stroke-width: 1.5;
		transition: fill 220ms var(--ease);
	}
	.tag text {
		fill: var(--world-text, #243c4c);
		font-size: 16px;
		font-weight: 500;
		transition: fill 220ms var(--ease);
	}
	.tag .mark {
		fill: none;
		stroke: var(--ink);
		stroke-width: 1.5;
	}
	.tag .sign {
		stroke: var(--ink);
		stroke-width: 1.9;
	}
	.label.lit .tag .plate {
		fill: #e6ece9;
	}
	.label.chosen .tag .plate {
		fill: var(--ink);
	}
	.label.chosen .tag text {
		fill: #fff;
		font-weight: 600;
	}
	.label.chosen .tag .mark {
		fill: #fff;
		stroke: #fff;
	}
	.label:focus-visible .tag .plate,
	.label.drop .tag .plate {
		stroke-width: 3.5;
	}

	/* Beads and the bands they ride on. */
	.band {
		stroke: color-mix(in srgb, var(--hue) 22%, var(--page));
		stroke-width: 62;
	}
	.band[data-group='resilience'] {
		stroke: color-mix(in srgb, var(--hue) 30%, transparent);
		stroke-width: 54;
	}
	.title {
		fill: var(--world-text, #243c4c);
		font-size: 16px;
		font-weight: 600;
	}
	.token {
		color: var(--ink);
	}
	.token .disc {
		fill: var(--paper-t);
		stroke: var(--hue);
		stroke-width: 2.25;
		transition:
			fill 220ms var(--ease),
			stroke 220ms var(--ease);
	}
	.token .label {
		fill: var(--world-muted, #4c6675);
		font-size: 17px;
		paint-order: stroke;
		stroke: var(--page);
		stroke-width: 4px;
		transition: fill 220ms var(--ease);
	}
	.token.lit .disc {
		fill: color-mix(in srgb, var(--hue) 30%, var(--paper-t));
	}
	.token.lit .label,
	.token.chosen .label {
		fill: var(--world-text, #243c4c);
	}
	.token.chosen .label {
		font-weight: 600;
	}
	.token.chosen {
		color: var(--on-hue);
	}
	.token.chosen .disc {
		fill: var(--hue);
		animation: land 420ms var(--ease);
	}
	.token:focus-visible .disc,
	.token.drop .disc {
		stroke: var(--ink);
		stroke-width: 3;
	}

	.badge circle {
		fill: var(--ink);
		stroke: var(--paper-t);
		stroke-width: 2;
	}
	.badge text,
	.tag .badge text {
		fill: #fff;
		font-size: 12px;
		font-weight: 600;
		text-anchor: middle;
		font-variant-numeric: tabular-nums;
		stroke: none;
	}

	/* Lines between the beads and the foodshed. */
	.reach {
		stroke: var(--faint);
		stroke-dasharray: 1 9;
		stroke-width: 2.2;
	}
	.reach.on {
		stroke: var(--hue);
		stroke-width: 3;
		animation: travel-wide 1.6s linear infinite;
	}
	.bolts path {
		stroke: var(--faint);
		stroke-dasharray: 0.06 0.1;
	}
	.bolts.on path {
		stroke: var(--hue);
		stroke-width: 2.6;
		stroke-dasharray: 1;
		animation: strike 450ms var(--ease) backwards;
	}

	.tip {
		position: absolute;
		z-index: 1;
		width: max-content;
		max-width: 270px;
		margin: 0;
		padding: 6px 10px;
		border-radius: 8px;
		background: var(--ink);
		color: #fff;
		font-size: 14px;
		line-height: 1.35;
		text-align: center;
		pointer-events: none;
		transform: translateX(-50%);
	}
	.tip.above {
		transform: translate(-50%, -100%);
	}

	@keyframes travel {
		to {
			stroke-dashoffset: -12;
		}
	}
	@keyframes travel-wide {
		to {
			stroke-dashoffset: -10;
		}
	}
	@keyframes strike {
		from {
			stroke-dashoffset: 1;
		}
		to {
			stroke-dashoffset: 0;
		}
	}
	@keyframes land {
		0% {
			r: 15px;
		}
		60% {
			r: 26px;
		}
	}
	@keyframes rise {
		0% {
			transform: translate(0, 4px);
			opacity: 0;
		}
		40% {
			opacity: 0.9;
		}
		100% {
			transform: translate(8px, -12px);
			opacity: 0;
		}
	}
	@keyframes drive {
		0% {
			translate: 0 0;
			opacity: 0;
		}
		8%,
		86% {
			opacity: 1;
		}
		100% {
			translate: var(--run);
			opacity: 0;
		}
	}
	@keyframes ply {
		to {
			translate: var(--run);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.stage :global(*) {
			animation: none !important;
			transition: none !important;
		}
	}
</style>

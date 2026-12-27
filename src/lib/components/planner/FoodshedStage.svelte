<!-- The live foodshed. The kernel uncovers this SVG before its controls appear.
     Selected places take on colour. The export only labels selected parts. -->
<script module>
	import { ELEMENT_ICONS } from '$lib/planner/element-icons.js';
	import { CX, CY, round, radians, line, onRing, onOrbit, RING } from '$lib/planner/boundary.js';

	const VIEW = [20, 14, 1372, 576];
	const R = 23;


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
			id: 'security',
			title: 'Food security outcomes',
			band: line(onOrbit, -52, -10),
			at: [1086, 62, 'middle'],
			tokens: [
				['availability', -50],
				['access', -35.5],
				['utilisation', -21],
				['stability', -9]
			].map((entry) => bead(onOrbit, 'right')(...entry))
		},
		{
			id: 'outcomes',
			title: 'Other outcomes',
			band: line(onOrbit, 14, 46),
			at: [1270, 332, 'middle'],
			tokens: [
				['economic', 14],
				['social', 29],
				['environmental', 45]
			].map((entry) => bead(onOrbit, 'right')(...entry))
		},
		{
			id: 'resilience',
			title: 'Ways to cope',
			band: line((a) => onRing(a), 28, 152),
			at: [CX, onRing(90)[1] + 22, 'middle'],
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
	// Stack the arcs in portrait so all symbols stay on screen at a touchable size.
	function arc(id, title, tokens, y, spacing, center = CX) {
		const row = tokens.map((token, i) => {
			const n = i - (tokens.length - 1) / 2;
			return { ...token, x: center + n * spacing, y: y + (y < CY ? 1 : -1) * n * n * 4 };
		});
		return {
			id, title, tokens: row, at: [center, y - 78, 'middle'],
			band: 'M' + row.map(({ x, y }) => x + ' ' + y).join('L')
		};
	}
	const PORTRAIT = [
		arc('security', 'Food security', GROUPS[2].tokens, -90, 116, 522),
		arc('outcomes', 'Other outcomes', GROUPS[3].tokens, -90, 116, 971),
		arc('drivers', 'Change and risk', [...GROUPS[0].tokens, ...GROUPS[1].tokens], 76, 147),
		arc('resilience', 'Ways to cope', GROUPS[4].tokens, 690, 130)
	];
	const RESILIENCE = GROUPS[4].tokens.map((token) => token.id);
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
	const OUTFLOWS = [...GROUPS[2].tokens, ...GROUPS[3].tokens].map((token) => ({ id: token.id, d: reach(token, true) }));
	const BOLTS = ['M-26 0 l-10 12 h10 l-10 14', 'M0 3 l-6 11 h10 l-6 12', 'M26 0 l10 12 h-10 l10 14'];

	// --- The model world: ground coordinates (x to the lower right, y to the lower left, z up) ---

	const KY = 0.47;
	const KZ = 1.25;
	const P = (x, y, z = 0) => [round(CX + x - y), round(CY + (x + y) * KY - z * KZ)];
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
		[25, 61, 93, 34],
		[39, 75, 43, 26],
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
				if (h > 45) {
					CITY.push(box('slate', x + 3, y + 3, 18, 18, 5, h), box(wall, x + 7, y + 7, 10, 10, 4, h + 5));
					if (h > 70) CITY.push(box('steel', x + 11, y + 11, 1, 1, 13, h + 9));
				}
				else if (h < 31) CITY.push(...roofX('terra', wall, x, y, BLOCK, BLOCK, h, 8));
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
	const TRUCK = [box('cream', -158, -5, 17, 10, 10, 3), box('terra', -140, -5, 8, 10, 8, 3)];
	const WHEELS = [P(-153, 5, 2), P(-137, 5, 2)];
	const TRUCK_RUN = P(-104, 0).map((v, i) => round(v - P(-132, 0)[i]));
	const BOAT = [
		box('hull', 184, -3, 42, 14, 5),
		box('terra', 188, -1, 10, 10, 7, 5),
		box('wheat', 199, -1, 10, 10, 7, 5),
		box('cream', 213, 0, 9, 8, 11, 5)
	];
	const BOAT_RUN = P(244, 0).map((v, i) => round(v - P(184, 0)[i]));

	// The ground: two roads through the city, a lake at the end of one, a river out of it.
	const strip = (x0, y0, x1, y1) => poly(P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1));
	// Long shadows fall from the buildings towards the front edge.
	const SHADOWS = [
		[-212, 16, 56, 36, 21], [12, -226, 60, 40, 17],
		[-62, -62, 124, 124, 18], [80, 14, 46, 34, 10]
	].map(([x, y, w, h, depth]) => poly(
		P(x, y + h), P(x + w, y + h), P(x + w, y),
		P(x + w + depth * 1.6, y + depth * .45), P(x + w + depth * 1.6, y + h + depth * .45),
		P(x + depth * 1.6, y + h + depth * .45)
	)).join('');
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
	const RIVER = 'M985 440 C1050 469 1016 520 1060 579 S1080 702 1150 850 S1190 1200 1160 1600';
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
	// Scattered points of light along the edges of the fields and the river.
	const LIGHTS = Array.from({ length: 142 }, (_, i) => {
		const a = i * 137.508;
		const [x, y] = onRing(a, -26 - 92 * Math.sin(i * 24) ** 2);
		return 'M' + x + ' ' + y + 'h' + (i % 3 + .4);
	}).join('');
	const CONTOURS = Array.from({ length: 12 }, (_, i) =>
		line(a => onRing(a, -10 - 5 * i + 6 * Math.sin(radians(a * 11 + i * 4))), -90, 270)
	);
	const PINES = Array.from({ length: 120 }, (_, i) => {
		const [x, y] = onRing(187 + i * 1.36, -26 - 50 * Math.sin(i * 17) ** 2);
		const h = 4 + 19 * Math.sin(i * 11) ** 4;
		return poly([x - h * .21, y], [x, round(y - h)], [x + h * .21, y]);
	}).join('');

	// Where each thing's name tag sits.
	const THINGS = [
		{ id: 'production', tag: [466, 287], pin: [500, 268] },
		{ id: 'processing', tag: [904, 211], pin: [923, 219] },
		{ id: 'distribution', tag: [884, 368], pin: [896, 402] },
		{ id: 'retailing_marketing', tag: [786, 410], pin: [792, 392] },
		{ id: 'consumption', tag: [712, 199], pin: [718, 222] },
		{ id: 'waste_management', tag: [539, 387], pin: [548, 372] }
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
		guidance = {},
		selected = [],
		sheet = false,
		compact = false,
		hot = [],
		badges = {},
		dropTarget = null,
		onpick = () => {},
		onhover = () => {}
	} = $props();

	let root;
	let hovered = $state(null);
	let tipNode;
	let tip = $state.raw(null);

	const portrait = $derived(compact && !sheet);
	const groups = $derived(portrait ? PORTRAIT : GROUPS);
	const chosen = $derived(new Set(selected));
	const lit = $derived(new Set([...hot, hovered, dropTarget].filter(Boolean)));
	const cope = $derived(RESILIENCE.filter((id) => chosen.has(id)).length);
	const name = (id) => labels[id] ?? id.replaceAll('_', ' ');

	function layoutTip() {
		if (!tip || !tipNode || !root) return;
		const frame = root.getBoundingClientRect();
		const card = tipNode.getBoundingClientRect();
		const minLeft = Math.max(12, frame.left + 12);
		const maxRight = Math.min(window.innerWidth - 12, frame.right - 12);
		const minTop = Math.max(12, frame.top + 12);
		const maxBottom = Math.min(window.innerHeight - 12, frame.bottom - 12);
		const clampPosition = (value, low, high) => Math.max(low, Math.min(high, value));
		const x = frame.left + tip.x;
		const y = frame.top + tip.y;
		let left;
		let top;

		if (tip.kind === 'group') {
			left = clampPosition(x - card.width / 2, minLeft, maxRight - card.width);
			const below = frame.top + tip.bottom + 12;
			const above = frame.top + tip.top - card.height - 12;
			if (below + card.height <= maxBottom) top = below;
			else if (above >= minTop) top = above;
			else if (x + 16 + card.width <= maxRight) {
				left = x + 16;
				top = clampPosition(y - card.height / 2, minTop, maxBottom - card.height);
			} else if (x - 16 - card.width >= minLeft) {
				left = x - 16 - card.width;
				top = clampPosition(y - card.height / 2, minTop, maxBottom - card.height);
			} else top = clampPosition(below, minTop, maxBottom - card.height);
		} else {
			const right = x + 18;
			const leftOf = x - 18 - card.width;
			if (right + card.width <= maxRight) {
				left = right;
				top = clampPosition(y - card.height / 2, minTop, maxBottom - card.height);
			} else if (leftOf >= minLeft) {
				left = leftOf;
				top = clampPosition(y - card.height / 2, minTop, maxBottom - card.height);
			} else {
				left = clampPosition(x - card.width / 2, minLeft, maxRight - card.width);
				const below = y + 18;
				const above = y - card.height - 18;
				top = below + card.height <= maxBottom ? below :
					above >= minTop ? above : clampPosition(below, minTop, maxBottom - card.height);
			}
		}

		const scaleX = frame.width / root.clientWidth || 1;
		const scaleY = frame.height / root.clientHeight || 1;
		tipNode.style.left = `${(left - frame.left) / scaleX}px`;
		tipNode.style.top = `${(top - frame.top) / scaleY}px`;
	}

	function attachTip(node) {
		tipNode = node;
		layoutTip();
		const observer = new ResizeObserver(layoutTip);
		observer.observe(root);
		observer.observe(node);
		return () => {
			observer.disconnect();
			if (tipNode === node) tipNode = null;
		};
	}

	function point(id, node = id && root?.querySelector(`[data-part="${id}"]`)) {
		hovered = id;
		onhover(id);
		if (!id || !hints[id] || !node || !root) return (tip = null);
		const box = (node.querySelector('[data-anchor]') ?? node).getBoundingClientRect();
		const frame = root.getBoundingClientRect();
		tip = {
			id,
			title: name(id),
			text: hints[id],
			kind: node.classList.contains('label') ? 'activity' : 'point',
			x: box.left + box.width / 2 - frame.left,
			y: box.top + box.height / 2 - frame.top
		};
	}

	function explain(event, group) {
		const box = event.currentTarget.getBoundingClientRect();
		const frame = root.getBoundingClientRect();
		tip = {
			id: group.id,
			title: group.title,
			text: guidance[group.id],
			kind: 'group',
			x: box.left + box.width / 2 - frame.left,
			y: box.top + box.height / 2 - frame.top,
			top: box.top - frame.top,
			bottom: box.bottom - frame.top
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
		<g class="badge" pointer-events="none" transform="translate({x} {y})">
			<circle r="11" />
			<text y="0.5">{badges[id]}</text>
		</g>
	{/if}
{/snippet}

{#snippet button(id, kind, body)}
	<g
		class={[kind, chosen.has(id) && 'chosen', (sheet || hovered === id) && 'named', tip?.id === id && !sheet && 'tip-open', lit.has(id) && 'lit', dropTarget === id && 'drop']}
		data-part={id}
		role="button"
		tabindex="0"
		aria-label={name(id)}
		aria-describedby={tip?.id === id && !sheet ? 'foodshed-tip' : undefined}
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
	{@const expanded = !portrait && (sheet || hovered === spec.id)}
	{#snippet body()}
		<path class="stem" d={plate.stem} />
		<circle class="pin" cx={spec.pin[0]} cy={spec.pin[1]} r="3" />
		<g class="tag" data-anchor transform="translate({spec.tag[0]} {spec.tag[1]}) scale({portrait ? 2.45 : 1})">
			<circle class="target" r="22" />
			<rect class="plate" x="-15" y={-plate.h / 2} width={plate.w} height={plate.h} />
			<circle class="mark" r="11" />
			<path class="sign" d={chosen.has(spec.id) ? 'M-4 0 l3 3.4 l5.4 -6.8' : 'M-4 0 h8 M0 -4 v8'} />
			{#each text as row, i (i)}
				<text x="16" y={(i - (text.length - 1) / 2) * 18 + 0.5}>{row}</text>
			{/each}
			{@render badge(spec.id, expanded ? plate.w - 19 : (portrait ? 10 : 14), expanded ? -plate.h / 2 + 2 : (portrait ? -10 : -14))}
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
		<g transform="translate({spec.x} {spec.y}) scale({portrait ? 2 : 1})">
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

<div class="stage" {@attach (node) => { root = node; }}>
	<svg
		viewBox={portrait ? '240 -210 960 1052' : VIEW.join(' ')}
		class={portrait ? 'portrait' : undefined}
		preserveAspectRatio="xMidYMid meet"
		role="group"
		aria-label="A foodshed and what shapes it"
		data-map
	>
		<defs>
			<linearGradient id="approach" gradientUnits="userSpaceOnUse" x1="30" x2="400" y1="0" y2="0">
				<stop stop-color="#a4bac4" stop-opacity="0" />
				<stop offset="1" stop-color="#a4bac4" stop-opacity=".55" />
			</linearGradient>
			<linearGradient id="earth" x2="0" y2="1">
				<stop stop-color="#f1bcac" />
				<stop offset=".31" stop-color="#8fa6ae" />
				<stop offset=".76" stop-color="#607e8e" />
				<stop offset="1" stop-color="#354f64" />
			</linearGradient>
			<linearGradient id="water" x2=".8" y2="1">
				<stop stop-color="#ffcead" />
				<stop offset=".35" stop-color="#8ab8c6" />
				<stop offset="1" stop-color="#416579" />
			</linearGradient>
			<clipPath id="stage-world"><path d={RING} /></clipPath>
		</defs>

		<g>
			<g class="routes" aria-hidden="true">
				<path class="road" d={ROAD_OUT} />
				<path class="river" d={RIVER} />
			</g>
			<!-- The bands the beads ride on, and what passes between them and the foodshed. -->
			{#each groups as group (group.id)}
				{@const any = group.tokens.some((spec) => chosen.has(spec.id))}
				{#if !sheet || any}
					<path class="band" data-group={group.id} d={group.band} />
				{/if}
			{/each}
			{#if !portrait}
				<g class="flows" data-group="drivers">
					{#each INFLOWS as flow (flow.id)}
						{#if !sheet || chosen.has(flow.id)}
							<path class={['reach', chosen.has(flow.id) && 'on']} d={flow.d} />
						{/if}
					{/each}
				</g>
				<g class="flows" data-group="outcomes">
					{#each OUTFLOWS as flow (flow.id)}
						{#if !sheet || chosen.has(flow.id)}
							<path class={['reach', chosen.has(flow.id) && 'on']} d={flow.d} />
						{/if}
					{/each}
				</g>
				{#if !sheet || chosen.has('disturbances')}
					<g
						class={['bolts', chosen.has('disturbances') && 'on']}
						transform="translate({SHOCK.x} {SHOCK.y + R + 5})"
					>
						{#each BOLTS as d (d)}
							<path {d} pathLength="1" />
						{/each}
					</g>
				{/if}
			{/if}

			<!-- The foodshed. -->
			<g class={["world", chosen.has("environmental") && "verdant"]}>
				<path class="ground" d={RING} />
				<g clip-path="url(#stage-world)">
					<g class="scenery">
						{#each CONTOURS as d (d)}
							<path class="contour" {d} />
						{/each}
						<path class="pines" d={PINES} />
						<path class="road" d={ROAD_OUT} />
						<path class="long-shadow" d={SHADOWS} />
						{#each ROADS as d (d)}
							<path class="road" {d} />
						{/each}
						<path class="river" d={RIVER} />
						<path class="lake" d={LAKE} />
						<path class="ripple" d={RIPPLES} />
						<path class="lights" d={LIGHTS} />
						{#each LANES as path (path.id)}
							{#if chosen.has(path.id)}
								<path class="travel" d={path.d} />
							{/if}
						{/each}
					</g>
					<g class="things">
						{@render thing('distribution', transport)}
						{@render thing('production', farm)}
						{@render thing('processing', mill)}
						{@render thing('consumption', city)}
						{@render thing('waste_management', compost)}
						{@render thing('retailing_marketing', market)}
					</g>
					<g class="scenery">{@render grove(WOODS)}</g>
				</g>
				<path class="ring" data-boundary d={RING} />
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
			{#each groups as group (group.id)}
				{@const any = group.tokens.some((spec) => chosen.has(spec.id))}
				<g class="group" data-group={group.id}>
					{#if group.title && (!sheet || any)}
						<text class="title" x={group.at[0]} y={group.at[1]} text-anchor={group.at[2]}
							role="button" tabindex="0" aria-label={group.title + '. ' + guidance[group.id]}
							aria-describedby={tip?.id === group.id && !sheet ? 'foodshed-tip' : undefined}
							onpointerenter={(event) => explain(event, group)}
							onpointerleave={() => tip = null}
							onfocus={(event) => explain(event, group)}
							onblur={() => tip = null}
							onclick={(event) => explain(event, group)}
							onkeydown={(event) => {
								if (event.key === 'Escape') tip = null;
								if (event.key === 'Enter' || event.key === ' ') {
									event.preventDefault();
									explain(event, group);
								}
							}}>{group.title.toUpperCase()}</text>
					{/if}
					{#each group.tokens as spec (spec.id)}
						{@render token(spec)}
					{/each}
				</g>
			{/each}
		</g>
	</svg>

	{#if tip && !sheet}
		{#key tip.id}
			<div {@attach attachTip} id="foodshed-tip" class="tip" role="tooltip">
				<span class="tip-mark" aria-hidden="true">{chosen.has(tip.id) ? '✓' : '+'}</span>
				<div class="tip-copy">
					<strong>{tip.title}</strong>
					<span>{tip.text}</span>
				</div>
			</div>
		{/key}
	{/if}
</div>

<style>
	.stage {
		--ink: #152f40;
		--line: var(--world-line, #4f6878);
		--gold: var(--world-gold, #e5bd45);
		--terra: var(--world-terra, #d9694a);
		--teal: var(--world-teal, #2f8f9d);
		--plum: var(--world-plum, #77598f);
		--paper-t: #ede0d9;
		--paper-l: #a7bac2;
		--paper-r: #405e72;
		--paper-line: #425f71;
		--ease: cubic-bezier(0.2, 0.7, 0.2, 1);
		position: relative;
		width: 100%;
		height: 100%;
	}

	svg {
		display: block;
		width: 100%;
		height: 100%;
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
	[data-group='security'], [data-group='outcomes'] {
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

	.scenery, .routes {
		pointer-events: none;
		stroke: none;
	}
	.ground { fill: url(#earth); stroke: #453b5a; stroke-width: 2; }
	.contour { stroke: #ffebcb30; stroke-width: .8; }
	.pines { fill: #324f60; opacity: .53; }
	.road { fill: #344a5f9e; }
	.routes .road { fill: url(#approach); }
	.routes .river { opacity: .46; }
	.lake { fill: url(#water); stroke: #ffe4c7; stroke-width: 1; }
	.ripple { stroke: #fff2cc; stroke-width: 1.4; opacity: .8; }
	.river { stroke: #7eb2c4; stroke-width: 20; }
	.lights { stroke: #ffdda6; stroke-width: 1.5; animation: shimmer 5s ease-in-out infinite alternate; }
	@keyframes shimmer { from { opacity: .24; } to { opacity: .85; } }
	.travel {
		stroke: #ffe18d;
		stroke-width: 2.6;
		stroke-dasharray: 1 11;
		animation: travel 1.6s linear 3;
	}
	.long-shadow { fill: #34254140; }
	.shadow { fill: #28224250; stroke: none; }
	.trunk { stroke: #433653; stroke-width: 2; }
	.crown { fill: #203e50; stroke: none; }
	.crown-light { fill: #587881; stroke: none; }
	.verdant .pines { fill: #134d42; opacity: .94; }
	.verdant .crown { fill: #21755c; }
	.verdant .crown-light { fill: #a8ed96; }
	.verdant .thing .park { opacity: 1; }
	.verdant .thing :global(.m-leaf .r) { fill: #74ca82; }
	.pines, .crown, .crown-light { transition: fill .55s ease, opacity .55s ease; }
	.ring {
		stroke: #fff3cc;
		stroke-dasharray: 4 6;
		stroke-width: 1.6;
		vector-effect: non-scaling-stroke;
	}
	.shield {
		stroke: #ffd478;
		stroke-width: 5;
		stroke-linecap: butt;
		transition: stroke-dasharray 500ms var(--ease), stroke-dashoffset 500ms var(--ease);
	}
	:global([data-opening]) :is(.ring, .group, .routes, .band, .tags, .flows, .bolts) { opacity: 0; }
	.routes, .tags { transition: opacity 550ms ease; }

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

	/* Cool faces catch colour one facet at a time. */
	[data-part],
	[data-art] {
		cursor: pointer;
		outline: none;
	}
	.thing {
		--paint: 0%;
		stroke: none;
	}
	.thing :global(.m-wheat) { --paper-t: #c6afae; }
	.thing :global(.m-green) { --paper-t: #817e9f; }
	.thing :global(.m-olive) { --paper-t: #a69ab4; }
	.thing :global(.m-steel) { --paper-l: #9995b5; --paper-r: #434264; }
	.thing :global(.m-blush) { --paper-l: #c9b0b7; --paper-r: #716083; }
	.thing :global(.m-slate) { --paper-t: #9c8caa; --paper-l: #8e7c9a; }
	.thing :global(.m-terra) { --paper-t: #a78396; --paper-l: #967f95; }
	.thing.lit {
		--paint: 45%;
	}
	.thing.chosen {
		--paint: 92%;
	}
	.thing :global(path) {
		stroke: color-mix(in srgb, var(--r) var(--paint), var(--paper-line));
		stroke-width: 0.55;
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
		stroke-width: 1;
	}
	.thing :global(.win) {
		fill: color-mix(in srgb, var(--t) var(--paint), #514665);
		stroke: none;
	}
	.thing :global(.lamp) {
		fill: color-mix(in srgb, #f6cf52 var(--paint), #ffe6aa);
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
		stroke-width: 0.55;
		opacity: 0;
	}
	.thing.chosen .smoke {
		animation: rise 4.5s ease-in-out 2;
	}
	/* The truck brings in the harvest; the boat plies the lake. */
	.thing.chosen .truck {
		animation: drive 7s linear 3;
	}
	.thing.chosen .boat {
		animation: ply 9s ease-in-out 2 alternate;
	}

	.portrait .title { font-size: 30px; }
	.portrait .token .label, .portrait .tag > :is(.plate, text), .portrait .stem, .portrait .pin { display: none; }
	.portrait .tag .target { r: 18px; }


	/* Show names on hover, keyboard focus and the static plan export. */
	.label .stem, .label .pin { stroke: #fff1d9; stroke-width: 1; }
	.label .pin { fill: #fff1d9; }
	.tag .target { fill: transparent; stroke: none; pointer-events: all; }
	.tag .plate { fill: #18313f; stroke: #ffdeb4; stroke-width: 1; }
	.tag text { fill: #fff4df; font-size: 16px; font-weight: 500; }
	.tag .mark { fill: #193647; stroke: #ffe7c0; stroke-width: 1.4; }
	.tag .sign { stroke: #ffedc5; stroke-width: 1.8; pointer-events: none; }
	.label.chosen .tag .plate { fill: #ffd38d; }
	.label.chosen .tag > text { fill: #261e3e; }
	.label.chosen .tag .mark { fill: #ffd38d; }
	.label.chosen .tag .sign { stroke: #163342; }
	.label:focus-visible .tag .plate, .label.drop .tag .plate { stroke-width: 3; }
	.label:not(.named) :is(.stem, .pin, .plate),
	.label:not(.named) .tag > text,
	.token:not(.named) .label {
		opacity: 0;
		pointer-events: none;
	}
	.label.tip-open :is(.stem, .pin, .tag),
	.token.tip-open .label {
		opacity: 0;
	}
	.band {
		stroke: #f7deea52;
		stroke-width: 1;
	}
	.group { --tint: #ffba96; }
	.group[data-group='security'], .group[data-group='outcomes'] { --tint: #94ebe0; }
	.group[data-group='resilience'] { --tint: #ffda84; }
	.group[data-group='shocks'] { --tint: #e4cbe7; }
	.title {
		fill: var(--tint);
		font-size: 14px;
		font-weight: 600;
		letter-spacing: 1.2px;
		pointer-events: bounding-box;
		cursor: help;
	}
	.title:hover, .title:focus-visible { text-decoration: underline; }
	.token:not(.chosen) { color: var(--tint); }
	.token { color: #fff0d6; }
	.token .disc {
		fill: #203f50;
		stroke: var(--tint);
		stroke-width: 1.2;
		transition: fill 220ms var(--ease), stroke 220ms var(--ease);
	}
	.token .label {
		fill: #fff6dd;
		font-size: 17px;
	}
	.token.lit .disc { fill: #6a546c; stroke: #ffe4bd; }
	.token.chosen .label { font-weight: 600; }
	.token.chosen { color: var(--on-hue); }
	.token.chosen .disc {
		fill: var(--hue);
		stroke: #ffdeb4;
		animation: land 420ms var(--ease);
	}
	.token:focus-visible .disc, .token.drop .disc {
		stroke: #ffdea8;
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
		font-size: 14px;
		font-weight: 600;
		text-anchor: middle;
		font-variant-numeric: tabular-nums;
		stroke: none;
	}

	/* Lines between the beads and the foodshed. */
	.reach {
		stroke: #f7deea50;
		stroke-dasharray: 1 9;
		stroke-width: 2.2;
	}
	.reach.on {
		stroke: var(--hue);
		stroke-width: 3;
		animation: travel-wide 1.6s linear 3;
	}
	.bolts path {
		stroke: #f7deea50;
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
		z-index: 5;
		box-sizing: border-box;
		width: min(270px, calc(100vw - 24px));
		margin: 0;
		padding: 12px;
		background: var(--ink);
		color: #fff;
		font-size: 14px;
		line-height: 1.35;
		text-align: left;
		pointer-events: none;
		display: grid;
		grid-template-columns: 30px minmax(0, 1fr);
		align-items: start;
		column-gap: 12px;
	}
	.tip-mark {
		display: grid;
		align-self: center;
		width: 30px;
		height: 30px;
		place-items: center;
		border: 1px solid #ffe7c0;
		background: #193647;
		color: #ffedc5;
		font-size: 19px;
		line-height: 1;
	}
	.tip-copy {
		min-width: 0;
		display: grid;
		gap: 5px;
	}
	.tip-copy strong {
		font-size: 15px;
		font-weight: 650;
		line-height: 1.2;
	}
	.tip-copy span {
		color: #e4edf0;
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

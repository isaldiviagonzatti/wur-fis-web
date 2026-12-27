/**
 * Physics and geometry of the ink blob behind the home headline: a jelly outline
 * in polar form that drifts, bounces off the edges of its box and keeps its area
 * when the mouse pushes it. No DOM, so it also runs under node.
 */

export const POINTS = 96;
const STEP = (Math.PI * 2) / POINTS;
const DT = 1 / 120;
const MAX_FRAME = 0.05;

const SETTINGS = {
	// Size, as shares of the box and limits in px for the mean radius.
	radiusShare: 0.27,
	minMeanRadius: 40,
	maxMeanRadius: 175,
	// Shape of a point's radius, in mean radii.
	minRadius: 0.25,
	maxRadius: 1.75,
	// Ambient silhouette: [harmonic, amplitude, phase drift in rad/s].
	harmonics: [
		[2, 0.11, 0.07],
		[3, 0.11, -0.11],
		[4, 0.06, 0.16],
		[5, 0.035, -0.19]
	],
	stiffness: 30,
	damping: 3.5,
	tension: 450,
	viscosity: 30,
	ironing: 0.06,
	surfaceSpeed: 1.4, // mean radii per second
	memoryGain: 3,
	memoryFade: 12, // seconds
	memoryLimit: 0.6,
	// Pointer.
	disc: 22, // px, at most `discShare` of the mean radius
	discShare: 0.25,
	slipRadius: 0.3,
	slipDepth: 0.45,
	dentStep: 0.06,
	bulgeWidth: 0.27,
	// Travel.
	cruise: 80, // px/s, slower for a blob smaller than `fullSpeedRadius`
	fullSpeedRadius: 100,
	touchedSpeed: 0.2,
	touchedSettle: 0.2,
	maxSpeed: 3.5,
	pushAway: 1,
	speedSettle: 0.7,
	wallInset: 6,
	bounceDepth: 22, // px at full speed
	// Ink, in mean radii.
	inkThin: 0.029,
	inkThick: 0.12
};

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const angleBetween = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const gaussian = (distance, width) => Math.exp(-0.5 * (distance / width) ** 2);

function meanRadiusFor(width, height) {
	return clamp(
		SETTINGS.radiusShare * Math.min(height, width * 0.5),
		SETTINGS.minMeanRadius,
		SETTINGS.maxMeanRadius
	);
}

const cruiseSpeed = (radius) =>
	SETTINGS.cruise * Math.min(1, radius / SETTINGS.fullSpeedRadius);

/** Area of the polygon through radii spaced evenly around a centre. */
function radialArea(r) {
	let sum = 0;
	for (let i = 0; i < POINTS; i += 1) sum += r[i] * r[(i + 1) % POINTS];
	return 0.5 * Math.sin(STEP) * sum;
}

export function blobArea(points) {
	let sum = 0;
	for (let i = 0; i < points.length; i += 1) {
		const next = points[(i + 1) % points.length];
		sum += points[i].x * next.y - next.x * points[i].y;
	}
	return Math.abs(sum) / 2;
}

export const targetArea = (blob) => Math.PI * blob.radius ** 2;

function setAmbient(blob) {
	const { ambient, radius, phases, time } = blob;
	for (let i = 0; i < POINTS; i += 1) {
		const angle = i * STEP;
		let value = 1;
		for (let h = 0; h < SETTINGS.harmonics.length; h += 1) {
			const [order, amplitude, drift] = SETTINGS.harmonics[h];
			value += amplitude * Math.sin(order * angle + phases[h] + drift * time);
		}
		ambient[i] = radius * value;
	}
	const scale = Math.sqrt(targetArea(blob) / radialArea(ambient));
	for (let i = 0; i < POINTS; i += 1) ambient[i] *= scale;
}

export function createBlob(width, height, random = Math.random) {
	const radius = meanRadiusFor(width, height);
	const heading = random() * Math.PI * 2;
	// Away from the axes, so the first bounces already cross the whole box.
	const across = Math.sign(Math.cos(heading) || 1) * clamp(Math.abs(Math.cos(heading)), 0.55, 0.85);
	const down = Math.sign(Math.sin(heading) || 1) * Math.sqrt(1 - across ** 2);
	const blob = {
		random,
		width,
		height,
		radius,
		time: 0,
		leftover: 0,
		x: clamp(width * (0.55 + 0.2 * random()), radius, Math.max(radius, width - radius)),
		y: height * 0.5,
		vx: across * cruiseSpeed(radius),
		vy: down * cruiseSpeed(radius),
		spin: random() * Math.PI * 2,
		spinRate: (random() < 0.5 ? -1 : 1) * (0.1 + 0.08 * random()),
		phases: SETTINGS.harmonics.map(() => random() * Math.PI * 2),
		inkPhases: [random(), random(), random()].map((value) => value * Math.PI * 2),
		ambient: new Float64Array(POINTS),
		memory: new Float64Array(POINTS),
		r: new Float64Array(POINTS),
		rv: new Float64Array(POINTS),
		upper: new Float64Array(POINTS),
		pointer: null,
		lastPointer: null,
		pointerIdle: 0,
		side: null,
		contact: null,
		reach: 0,
		wallTime: 0,
		wallSteps: { left: 0, right: 0, top: 0, bottom: 0 }
	};
	setAmbient(blob);
	blob.r.set(blob.ambient);
	return blob;
}

export function resizeBlob(blob, width, height) {
	const radius = meanRadiusFor(width, height);
	const scale = radius / blob.radius;
	for (const values of [blob.r, blob.rv, blob.memory, blob.ambient]) {
		for (let i = 0; i < POINTS; i += 1) values[i] *= scale;
	}
	const margin = SETTINGS.wallInset + 0.5 * radius;
	blob.x = clamp((blob.x * width) / blob.width, margin, Math.max(margin, width - margin));
	blob.y = clamp((blob.y * height) / blob.height, margin, Math.max(margin, height - margin));
	Object.assign(blob, { width, height, radius });
	releasePointer(blob);
}

export function movePointer(blob, x, y) {
	blob.pointer = { x, y };
	blob.pointerIdle = 0;
}

export function releasePointer(blob) {
	blob.pointer = null;
	blob.lastPointer = null;
	blob.side = null;
}

/** Distance from the centre to the walls along one direction. */
function wallDistance(blob, cosine, sine) {
	const inset = SETTINGS.wallInset;
	let distance = Infinity;
	if (cosine > 1e-4) distance = (blob.width - inset - blob.x) / cosine;
	else if (cosine < -1e-4) distance = (inset - blob.x) / cosine;
	if (sine > 1e-4) distance = Math.min(distance, (blob.height - inset - blob.y) / sine);
	else if (sine < -1e-4) distance = Math.min(distance, (inset - blob.y) / sine);
	return Math.max(0, distance);
}

function radiusAt(blob, angle) {
	const position = ((((angle - blob.spin) / STEP) % POINTS) + POINTS) % POINTS;
	const low = Math.floor(position) % POINTS;
	const fraction = position - Math.floor(position);
	return blob.r[low] + (blob.r[(low + 1) % POINTS] - blob.r[low]) * fraction;
}

/** Elastic outline: springs to the rest shape, smoothed between neighbours. */
function relax(blob) {
	const { r, rv, ambient, memory } = blob;
	const { stiffness, damping, tension, viscosity } = SETTINGS;
	const offset = new Float64Array(POINTS);
	const speed = rv.slice();
	for (let i = 0; i < POINTS; i += 1) offset[i] = r[i] - ambient[i] - memory[i];
	for (let i = 0; i < POINTS; i += 1) {
		const before = (i + POINTS - 1) % POINTS;
		const after = (i + 1) % POINTS;
		const acceleration =
			-stiffness * offset[i] +
			tension * (offset[before] + offset[after] - 2 * offset[i]) +
			viscosity * (speed[before] + speed[after] - 2 * speed[i]) -
			damping * speed[i];
		rv[i] += acceleration * DT;
		r[i] += rv[i] * DT;
	}
}

/**
 * Iron out ripples only a few points long (kinks left by the finger or a wall)
 * and leave the lobes, dents and bulges as they are.
 */
function iron(blob) {
	const { r, ambient, upper } = blob;
	const curve = (values) =>
		values.map(
			(value, i) => values[(i + POINTS - 1) % POINTS] + values[(i + 1) % POINTS] - 2 * value
		);
	const fine = curve(curve(r.map((value, i) => value - ambient[i])));
	for (let i = 0; i < POINTS; i += 1) r[i] = Math.min(r[i] - SETTINGS.ironing * fine[i], upper[i]);
}

/**
 * The soft bounce: the centre is pushed back by as much as the unsquashed shape
 * would pass each wall, and a bounce ends with a small turn.
 */
function travel(blob) {
	const { ambient, memory, radius, random } = blob;
	const inset = SETTINGS.wallInset;
	let left = 0;
	let right = 0;
	let top = 0;
	let bottom = 0;
	for (let i = 0; i < POINTS; i += 1) {
		const angle = blob.spin + i * STEP;
		const rest = ambient[i] + memory[i];
		const x = blob.x + rest * Math.cos(angle);
		const y = blob.y + rest * Math.sin(angle);
		left = Math.max(left, inset - x);
		right = Math.max(right, x - (blob.width - inset));
		top = Math.max(top, inset - y);
		bottom = Math.max(bottom, y - (blob.height - inset));
	}
	const spring = (SETTINGS.cruise / SETTINGS.bounceDepth) ** 2;
	blob.vx += spring * (left - right) * DT;
	blob.vy += spring * (top - bottom) * DT;

	const speed = Math.hypot(blob.vx, blob.vy) || 1e-6;
	if (left || right || top || bottom) {
		blob.wallTime += DT;
		for (const [wall, depth] of Object.entries({ left, right, top, bottom })) {
			if (depth > 0) blob.wallSteps[wall] += 1;
		}
	} else {
		if (blob.wallTime > 0.15) {
			const turn = (random() - 0.5) * (Math.PI / 9);
			const x = blob.vx * Math.cos(turn) - blob.vy * Math.sin(turn);
			const y = blob.vx * Math.sin(turn) + blob.vy * Math.cos(turn);
			const across = clamp(Math.abs(x) / speed, 0.35, Math.sqrt(1 - 0.35 ** 2));
			blob.vx = Math.sign(blob.vx || 1) * across * speed;
			blob.vy = Math.sign(blob.vy || y || 1) * Math.sqrt(1 - across ** 2) * speed;
			const spin = clamp(Math.abs(blob.spinRate + (random() - 0.5) * 0.16), 0.08, 0.2);
			blob.spinRate = (random() < 0.2 ? -1 : 1) * Math.sign(blob.spinRate) * spin;
		}
		blob.wallTime = 0;
		// A finger only brakes the drift, so a pinch deforms rather than chases the
		// blob away, and a push can still turn it round.
		const wanted = cruiseSpeed(radius) * (blob.contact ? SETTINGS.touchedSpeed : 1);
		const settle = blob.contact ? SETTINGS.touchedSettle : SETTINGS.speedSettle;
		const now = Math.hypot(blob.vx, blob.vy) || 1e-6;
		if (!blob.contact || now > wanted) {
			const next = now + ((wanted - now) * DT) / settle;
			blob.vx *= next / now;
			blob.vy *= next / now;
		}
	}
	const fastest = cruiseSpeed(radius) * SETTINGS.maxSpeed;
	const current = Math.hypot(blob.vx, blob.vy);
	if (current > fastest) {
		blob.vx *= fastest / current;
		blob.vy *= fastest / current;
	}

	blob.x += blob.vx * DT;
	blob.y += blob.vy * DT;
	const margin = inset + 0.5 * radius;
	const x = clamp(blob.x, margin, Math.max(margin, blob.width - margin));
	const y = clamp(blob.y, margin, Math.max(margin, blob.height - margin));
	if (x !== blob.x) blob.vx = Math.abs(blob.vx) * Math.sign(x - blob.x);
	if (y !== blob.y) blob.vy = Math.abs(blob.vy) * Math.sign(y - blob.y);
	blob.x = x;
	blob.y = y;
	blob.spin += blob.spinRate * DT;
}

function setLimits(blob) {
	const { r, upper, radius } = blob;
	for (let i = 0; i < POINTS; i += 1) {
		const angle = blob.spin + i * STEP;
		upper[i] = Math.min(
			SETTINGS.maxRadius * radius,
			wallDistance(blob, Math.cos(angle), Math.sin(angle))
		);
		r[i] = Math.max(Math.min(r[i], upper[i]), Math.min(SETTINGS.minRadius * radius, upper[i]));
	}
}

/**
 * Where a new bulge grows: well away from the finger, where there is room and the
 * outline is not far out yet. Not in a deep dent either, which it would only fill.
 */
function chooseBulge(blob, angle) {
	let best = null;
	for (const degrees of [-150, -125, -105, 105, 125, 150, 180]) {
		const candidate = angle + (degrees * Math.PI) / 180;
		const room = wallDistance(blob, Math.cos(candidate), Math.sin(candidate)) / blob.radius;
		const score =
			Math.abs(radiusAt(blob, candidate) / blob.radius - 0.95) +
			3 * Math.max(0, 0.8 - radiusAt(blob, candidate) / blob.radius) +
			2 * Math.max(0, 1.5 - room) +
			0.35 * blob.random();
		if (!best || score < best.score) best = { angle: candidate - blob.spin, score };
	}
	return best.angle;
}

/** One position of the finger, a disc that dents the outline from either side. */
function touch(blob, point) {
	const { r, radius } = blob;
	const disc = Math.min(SETTINGS.disc, SETTINGS.discShare * radius);
	const distance = Math.hypot(point.x - blob.x, point.y - blob.y);
	const angle = Math.atan2(point.y - blob.y, point.x - blob.x);
	const edge = radiusAt(blob, angle);
	const slipRadius = SETTINGS.slipRadius * radius;

	// A side is only taken while the finger is clear of the ink, so nothing snaps.
	if (!blob.side) {
		if (distance > edge + disc) blob.side = 'outside';
		else if (distance < edge - disc && distance > slipRadius) blob.side = 'inside';
		return;
	}
	const sign = blob.side === 'outside' ? 1 : -1;
	// A parked finger inside lets go, so it cannot hold the blob captive.
	if (sign < 0 && blob.pointerIdle > 1.5) {
		blob.side = null;
		return;
	}
	const depth = sign > 0 ? edge - (distance - disc) : distance + disc - edge;
	if (depth <= 0) return;
	const tooFar = sign < 0 && distance + disc > SETTINGS.maxRadius * radius;
	if (distance < slipRadius || depth > SETTINGS.slipDepth * radius || tooFar) {
		blob.side = null;
		return;
	}

	const material = angle - blob.spin;
	const fresh = !blob.contact || blob.contact.sign !== sign;
	let bulge = fresh ? null : blob.contact.bulge;
	if (sign > 0 && (bulge === null || Math.abs(angleBetween(bulge, material)) < 1.4)) {
		bulge = chooseBulge(blob, angle);
	}
	blob.contact = { sign, angle: material, bulge, since: 0 };

	// The surface only moves so far in one step, however fast the finger does; less
	// still when the bulge is near the centre, where a little area goes a long way.
	const ease = sign > 0 ? clamp((radiusAt(blob, bulge + blob.spin) / edge) ** 2, 0.2, 1) : 1;
	const press = Math.min(depth, blob.reach * ease);
	blob.reach -= press / ease;
	// A push from inside raises a rounder hill than the dent a pinch leaves.
	const width = clamp((sign > 0 ? 50 : 42) / Math.max(edge, 1), sign > 0 ? 0.32 : 0.22, 0.55);
	for (let i = 0; i < POINTS; i += 1) {
		r[i] -= sign * press * gaussian(angleBetween(i * STEP, material), width);
	}

	const rest = blob.ambient[Math.round((((material / STEP) % POINTS) + POINTS) % POINTS) % POINTS];
	const lean = clamp(sign > 0 ? rest - (distance - disc) : distance + disc - rest, 0, radius);
	blob.vx -= sign * Math.cos(angle) * SETTINGS.pushAway * lean * DT;
	blob.vy -= sign * Math.sin(angle) * SETTINGS.pushAway * lean * DT;
}

/** Follow the pointer from where it was, in steps too short to jump through the ink. */
function sweep(blob, to) {
	const from = blob.lastPointer ?? to;
	const count = clamp(Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 8), 1, 128);
	for (let step = 1; step <= count; step += 1) {
		const share = step / count;
		touch(blob, { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share });
	}
	blob.lastPointer = to;
}

/**
 * Give back (or take) exactly the area that is missing: at the bulge while the
 * finger pushes in, away from the finger while it pushes out, else everywhere.
 */
function keepArea(blob) {
	const { r, upper, radius, contact } = blob;
	const target = targetArea(blob);
	const lower = SETTINGS.minRadius * radius;
	const share = new Float64Array(POINTS).fill(1);
	if (contact) {
		for (let i = 0; i < POINTS; i += 1) {
			const fromFinger = angleBetween(i * STEP, contact.angle);
			if (contact.sign > 0) {
				const atBulge = gaussian(angleBetween(i * STEP, contact.bulge), SETTINGS.bulgeWidth);
				share[i] = (atBulge + 0.006) * (1 - gaussian(fromFinger, 0.6));
			} else {
				share[i] = (1 - Math.cos(fromFinger)) / 2 + 0.004;
			}
		}
	}

	const weight = new Float64Array(POINTS);
	for (let pass = 0; pass < 12; pass += 1) {
		const missing = target - radialArea(r);
		if (Math.abs(missing) < target * 2e-4) return;
		let total = 0;
		for (let i = 0; i < POINTS; i += 1) {
			// Points ease off as they near a limit, the deep ones well before it.
			const room = missing > 0 ? (upper[i] - r[i]) / 0.2 : (r[i] - lower) / 0.8;
			weight[i] = share[i] * clamp(room / radius, 0, 1) ** (missing > 0 ? 1 : 2);
			total += weight[i];
		}
		if (total < 0.5 || pass > 7) {
			total = 0;
			for (let i = 0; i < POINTS; i += 1) {
				weight[i] = (missing > 0 ? upper[i] - r[i] : r[i] - lower) > 0.5 ? 1 : 0;
				total += weight[i];
			}
		}
		if (!total) return;
		const grow = (2 * missing) / (Math.sin(STEP) * total);
		for (let i = 0; i < POINTS; i += 1) {
			if (!weight[i]) continue;
			const next = Math.sqrt(Math.max(0, r[i] ** 2 + grow * weight[i]));
			r[i] = clamp(next, Math.min(lower, upper[i]), upper[i]);
		}
	}
}

function remember(blob) {
	const { r, ambient, memory, radius, contact } = blob;
	const limit = SETTINGS.memoryLimit * radius;
	const fade = Math.exp(-DT / SETTINGS.memoryFade);
	for (let i = 0; i < POINTS; i += 1) {
		memory[i] = contact
			? clamp(memory[i] + (r[i] - ambient[i] - memory[i]) * SETTINGS.memoryGain * DT, -limit, limit)
			: memory[i] * fade;
	}
}

function substep(blob, pointer) {
	blob.time += DT;
	blob.pointerIdle += DT;
	if (blob.contact) {
		blob.contact.since += DT;
		if (blob.contact.since > 0.2 || !blob.pointer) blob.contact = null;
	}
	setAmbient(blob);
	const before = blob.r.slice();
	relax(blob);
	travel(blob);
	setLimits(blob);
	blob.reach = SETTINGS.dentStep * blob.radius;
	if (pointer) sweep(blob, pointer);
	iron(blob);
	keepArea(blob);
	const fastest = SETTINGS.surfaceSpeed * blob.radius;
	for (let i = 0; i < POINTS; i += 1) {
		blob.rv[i] = clamp((blob.r[i] - before[i]) / DT, -fastest, fastest);
	}
	remember(blob);
}

/** Run the blob forward by one frame's worth of time, in fixed substeps. */
export function advanceBlob(blob, seconds) {
	blob.leftover += Math.min(seconds, MAX_FRAME);
	const count = Math.floor(blob.leftover / DT + 1e-6);
	blob.leftover -= count * DT;
	const from = blob.lastPointer ?? blob.pointer;
	const to = blob.pointer;
	for (let step = 1; step <= count; step += 1) {
		const share = step / count;
		substep(
			blob,
			to && { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share }
		);
	}
}

export function blobOutline(blob) {
	return Array.from({ length: POINTS }, (_, i) => {
		const angle = blob.spin + i * STEP;
		return { x: blob.x + blob.r[i] * Math.cos(angle), y: blob.y + blob.r[i] * Math.sin(angle) };
	});
}

function blur(values, reach, passes) {
	let current = values;
	for (let pass = 0; pass < passes; pass += 1) {
		current = current.map((_, i) => {
			let sum = 0;
			for (let k = -reach; k <= reach; k += 1) sum += current[(i + k + POINTS) % POINTS];
			return sum / (2 * reach + 1);
		});
	}
	return current;
}

/** Radius of the circle through three points, or Infinity where the outline bends inward. */
function bendRadius(a, b, c) {
	const turn = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
	if (turn <= 1e-6) return Infinity;
	const sides =
		Math.hypot(b.x - a.x, b.y - a.y) *
		Math.hypot(c.x - b.x, c.y - b.y) *
		Math.hypot(a.x - c.x, a.y - c.y);
	return sides / (2 * turn);
}

/**
 * Width of the ink at each point: thick on the lobes and thin in the dents, made
 * uneven by a few slow waves of its own, never wider than the bend it runs round.
 */
export function inkWidths(blob, points = blobOutline(blob)) {
	const { r, radius, inkPhases, time } = blob;
	let mean = 0;
	for (let i = 0; i < POINTS; i += 1) mean += r[i] / POINTS;
	const lobes = blur(Float64Array.from(r, (value) => value / mean - 1), 4, 3);
	const thin = SETTINGS.inkThin;
	const thick = SETTINGS.inkThick;
	const middle = (thin + thick) / 2;
	const half = (thick - thin) / 2;
	const wanted = lobes.map((lobe, i) => {
		const angle = i * STEP;
		const wave =
			0.55 * Math.sin(angle + inkPhases[0] + 0.11 * time) +
			0.45 * Math.sin(2 * angle + inkPhases[1] - 0.14 * time) +
			0.35 * Math.sin(3 * angle + inkPhases[2] + 0.19 * time);
		const raw = 0.07 + 0.21 * lobe + 0.036 * wave;
		return (middle + half * Math.tanh((raw - middle) / half)) * radius;
	});
	const room = wanted.map((width, i) =>
		Math.min(
			width,
			Math.max(
				thin * radius,
				0.7 *
					bendRadius(points[(i + POINTS - 3) % POINTS], points[i], points[(i + 3) % POINTS])
			)
		)
	);
	const eroded = room.map((_, i) => {
		let least = Infinity;
		for (let k = -2; k <= 2; k += 1) least = Math.min(least, room[(i + k + POINTS) % POINTS]);
		return least;
	});
	return blur(eroded, 3, 2);
}

/** A smooth closed curve through the points (Catmull-Rom written as cubics). */
function closedCurve(points) {
	const at = (i) => points[(i + points.length) % points.length];
	const text = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;
	let path = `M ${text(points[0].x, points[0].y)}`;
	for (let i = 0; i < points.length; i += 1) {
		const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
		path += ` C ${text(b.x + (c.x - a.x) / 6, b.y + (c.y - a.y) / 6)} ${text(c.x - (d.x - b.x) / 6, c.y - (d.y - b.y) / 6)} ${text(c.x, c.y)}`;
	}
	return `${path} Z`;
}

/** The ink line as one filled path: the outline, then its inner edge as a hole. */
export function blobPath(blob) {
	const outer = blobOutline(blob);
	const widths = inkWidths(blob, outer);
	const inner = outer.map((point, i) => {
		const before = outer[(i + POINTS - 1) % POINTS];
		const after = outer[(i + 1) % POINTS];
		const length = Math.hypot(after.x - before.x, after.y - before.y) || 1;
		return {
			x: point.x - ((after.y - before.y) / length) * widths[i],
			y: point.y + ((after.x - before.x) / length) * widths[i]
		};
	});
	return `${closedCurve(outer)} ${closedCurve(inner.reverse())}`;
}

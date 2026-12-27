/** Verify the landing blob's area, walls, travel and reaction to the pointer. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	POINTS,
	advanceBlob,
	blobArea,
	blobOutline,
	blobPath,
	createBlob,
	inkWidths,
	movePointer,
	releasePointer,
	resizeBlob,
	targetArea
} from '../src/lib/foodshed-blob.js';

const WIDTH = 1512;
const HEIGHT = 590;
const FRAME = 1 / 60;

function seeded(seed) {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let value = Math.imul(state ^ (state >>> 15), 1 | state);
		value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
		return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
	};
}

const angleBetween = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const worldAngle = (blob, i) => blob.spin + (i * Math.PI * 2) / POINTS;
const areaError = (blob) => Math.abs(blobArea(blobOutline(blob)) / targetArea(blob) - 1);
const notes = [];

/** One frame, with the checks every frame has to pass. */
function frame(blob, track, seconds = FRAME) {
	const before = blobOutline(blob);
	const centre = { x: blob.x, y: blob.y };
	advanceBlob(blob, seconds);
	const points = blobOutline(blob);
	for (const [i, point] of points.entries()) {
		assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y), 'finite points');
		assert.ok(point.x >= 0 && point.x <= blob.width, `inside horizontally: ${point.x}`);
		assert.ok(point.y >= 0 && point.y <= blob.height, `inside vertically: ${point.y}`);
		// The body's travel is not a jump of the outline.
		const jump = Math.hypot(
			point.x - blob.x - before[i].x + centre.x,
			point.y - blob.y - before[i].y + centre.y
		);
		track.jump = Math.max(track.jump ?? 0, jump / blob.radius);
	}
	track.area = Math.max(track.area ?? 0, areaError(blob));
}

/** A blob held in the middle of its box, so scripted strokes stay aimed. */
function still(seed = 7) {
	const blob = createBlob(WIDTH, HEIGHT, seeded(seed));
	Object.assign(blob, { x: WIDTH / 2, y: HEIGHT / 2, vx: 0, vy: 0, spinRate: 0, spin: 0 });
	return blob;
}

const edgeAt = (blob, angle) => {
	const points = blobOutline(blob);
	let best = 0;
	for (let i = 1; i < POINTS; i += 1) {
		if (Math.abs(angleBetween(worldAngle(blob, i), angle)) <
			Math.abs(angleBetween(worldAngle(blob, best), angle))) best = i;
	}
	return Math.hypot(points[best].x - blob.x, points[best].y - blob.y);
};

/** Move the finger along one ray, measured from where the centre started. */
function stroke(blob, track, angle, from, to, frames = 30) {
	const centre = { x: blob.x, y: blob.y };
	for (let step = 0; step <= frames; step += 1) {
		const distance = from + ((to - from) * step) / frames;
		movePointer(
			blob,
			centre.x + Math.cos(angle) * distance,
			centre.y + Math.sin(angle) * distance
		);
		frame(blob, track);
	}
}

function changes(blob, before, angle) {
	let dent = 0;
	let lobe = 0;
	for (let i = 0; i < POINTS; i += 1) {
		const change = (blob.r[i] - before[i]) / blob.radius;
		const away = Math.abs(angleBetween(worldAngle(blob, i), angle));
		if (away < 0.35) dent = Math.min(dent, change);
		if (away > Math.PI / 2) lobe = Math.max(lobe, change);
	}
	return { dent, lobe };
}

test('two minutes of drifting keep the area, the box and every wall in play', () => {
	const blob = createBlob(WIDTH, HEIGHT, seeded(1));
	const track = {};
	const seen = [];
	for (let i = 0; i < 120 * 60; i += 1) {
		frame(blob, track);
		if (i % 60 === 0) seen.push([blob.x, blob.y, blob.vx, blob.vy]);
	}
	assert.ok(track.area < 0.005, `area error ${track.area}`);
	for (const [wall, count] of Object.entries(blob.wallSteps)) assert.ok(count > 0, `${wall} wall hit`);
	let closest = Infinity;
	for (const [i, a] of seen.entries()) {
		for (const b of seen.slice(i + 10)) {
			closest = Math.min(closest, Math.hypot(...a.map((value, k) => value - b[k])));
		}
	}
	assert.ok(closest > 3, `no state returns: ${closest}`);
	notes.push(`drift: area error ${(track.area * 100).toFixed(3)}%, largest step ${track.jump.toFixed(3)} R0, ` +
		`closest revisit ${closest.toFixed(1)}`);
});

test('the silhouette has lobes and dents and the ink has thick and thin', () => {
	const blob = createBlob(WIDTH, HEIGHT, seeded(3));
	const ratios = [];
	const widths = [];
	for (let i = 0; i < 40 * 60; i += 1) {
		advanceBlob(blob, FRAME);
		if (i % 120) continue;
		const mean = blob.r.reduce((sum, value) => sum + value, 0) / POINTS;
		ratios.push(Math.min(...blob.r) / mean, Math.max(...blob.r) / mean);
		widths.push(...inkWidths(blob));
	}
	assert.ok(Math.min(...ratios) < 0.82 && Math.max(...ratios) > 1.18);
	assert.ok(Math.min(...widths) < 0.04 * blob.radius && Math.max(...widths) > 0.09 * blob.radius);
	assert.match(blobPath(blob), /^M [^Z]+ Z M [^Z]+ Z$/);
	notes.push(`radius ${Math.min(...ratios).toFixed(2)}-${Math.max(...ratios).toFixed(2)} of mean, ` +
		`ink ${Math.min(...widths).toFixed(1)}-${Math.max(...widths).toFixed(1)} px at R0 ${blob.radius.toFixed(0)}`);
});

for (const [name, angle, inward] of [
	['from the right', 0, true],
	['from the left', Math.PI, true],
	['from above', -Math.PI / 2, true],
	['from inside', 0, false]
]) {
	test(`a pinch ${name} keeps the area and moves it elsewhere`, () => {
		const blob = still();
		const track = {};
		const before = blob.r.slice();
		const edge = edgeAt(blob, angle);
		const depth = 0.5 * blob.radius;
		if (inward) stroke(blob, track, angle, edge + 60, edge + 22 - depth);
		else stroke(blob, track, angle, Math.max(edge - 80, blob.radius * 0.4), edge - 22 + depth);
		for (let i = 0; i < 20; i += 1) frame(blob, track);
		const during = changes(blob, before, angle);
		releasePointer(blob);
		for (let i = 0; i < 60; i += 1) frame(blob, track);
		const after = changes(blob, before, angle);
		assert.ok(track.area < 0.005, `area error ${track.area}`);
		assert.ok(track.jump < 0.35, `jump ${track.jump}`);
		if (inward) {
			assert.ok(during.dent < -0.3, `dent ${during.dent}`);
			assert.ok(during.lobe > 0.15, `lobe ${during.lobe}`);
			assert.ok(after.dent < -0.15 && after.lobe > 0.08, `kept ${after.dent} ${after.lobe}`);
		} else {
			const bulge = (edgeAt(blob, angle) - edge) / blob.radius;
			assert.ok(bulge > 0.15, `bulge ${bulge}`);
			assert.ok(Math.min(...blob.r.map((value, i) => value - before[i])) < 0, 'rest pays');
		}
		const figures = inward
			? `during dent ${during.dent.toFixed(2)} / lobe ${during.lobe.toFixed(2)} R0, ` +
				`1 s later ${after.dent.toFixed(2)} / ${after.lobe.toFixed(2)}`
			: `1 s later bulge ${((edgeAt(blob, angle) - edge) / blob.radius).toFixed(2)} R0`;
		notes.push(`pinch ${name}: ${figures}, area ${(track.area * 100).toFixed(3)}%, ` +
			`largest step ${track.jump.toFixed(2)} R0`);
	});
}

test('fast swipes through the shape do not make it jump', () => {
	const track = {};
	for (const speed of [40, 120, 400, 1200]) {
		const blob = still();
		for (let x = WIDTH / 2 + 400; x > WIDTH / 2 - 400; x -= speed) {
			movePointer(blob, x, HEIGHT / 2 + 10);
			frame(blob, track);
		}
		for (let i = 0; i < 30; i += 1) frame(blob, track);
	}
	assert.ok(track.area < 0.005, `area error ${track.area}`);
	assert.ok(track.jump < 0.35, `jump ${track.jump}`);
	notes.push(`swipes: largest step ${track.jump.toFixed(3)} R0, area ${(track.area * 100).toFixed(3)}%`);
});

for (const [name, x, y, angle] of [
	['a wall', WIDTH, HEIGHT / 2, Math.PI],
	['a corner', WIDTH, HEIGHT, (-3 * Math.PI) / 4]
]) {
	test(`a pinch against ${name} stays in the box with the same area`, () => {
		const blob = still();
		Object.assign(blob, { x: x - 0.6 * blob.radius, y: y === HEIGHT ? y - 0.6 * blob.radius : y });
		const track = {};
		// Placed by hand against the edge: let it settle before judging its steps.
		for (let i = 0; i < 20; i += 1) advanceBlob(blob, FRAME);
		const edge = edgeAt(blob, angle);
		stroke(blob, track, angle, edge + 50, edge - 0.45 * blob.radius);
		for (let i = 0; i < 60; i += 1) frame(blob, track);
		assert.ok(track.area < 0.005, `area error ${track.area}`);
		assert.ok(track.jump < 0.35, `jump ${track.jump}`);
		notes.push(`pinch at ${name}: area ${(track.area * 100).toFixed(3)}%, step ${track.jump.toFixed(2)}`);
	});
}

test('a parked pointer in the path dents the blob and turns it away', () => {
	const blob = createBlob(WIDTH, HEIGHT, seeded(5));
	Object.assign(blob, { x: 500, y: HEIGHT / 2, vx: 80, vy: 0 });
	const track = {};
	movePointer(blob, 800, HEIGHT / 2);
	let touched = 0;
	for (let i = 0; i < 6 * 60; i += 1) {
		frame(blob, track);
		if (blob.contact) touched += 1;
	}
	assert.ok(touched > 0, 'the pointer was met');
	assert.ok(blob.vx < 0 || Math.abs(blob.y - HEIGHT / 2) > 60, `turned: ${blob.vx}`);
	assert.ok(track.area < 0.005 && track.jump < 0.35);
	notes.push(`parked pointer: touched ${(touched / 60).toFixed(1)} s, velocity after ` +
		`${blob.vx.toFixed(0)}, ${blob.vy.toFixed(0)} px/s`);
});

test('a resize keeps the shape and the blob inside the new box', () => {
	const blob = createBlob(WIDTH, HEIGHT, seeded(2));
	const track = {};
	for (let i = 0; i < 300; i += 1) frame(blob, track);
	const shape = blob.r.map((value) => value / blob.radius);
	resizeBlob(blob, 960, 300);
	assert.ok(blob.r.every((value, i) => Math.abs(value / blob.radius - shape[i]) < 1e-9));
	for (let i = 0; i < 600; i += 1) frame(blob, track);
	assert.ok(track.area < 0.005, `area error ${track.area}`);
	notes.push(`resize: area error ${(track.area * 100).toFixed(3)}%`);
});

test('a restless mouse cannot break the blob, in a wide box, a low one or a phone', () => {
	const track = {};
	for (const [width, height] of [[WIDTH, HEIGHT], [940, 260], [768, 317], [390, 216], [320, 216]]) {
		const random = seeded(height);
		const blob = createBlob(width, height, random);
		let x = blob.x;
		let y = blob.y;
		for (let i = 0; i < 90 * 60; i += 1) {
			if (i % 40 === 0 && random() < 0.3) releasePointer(blob);
			else {
				const toBlob = random() < 0.05;
				x = toBlob ? blob.x + (random() - 0.5) * 3 * blob.radius : x + (random() - 0.5) * 60;
				y = toBlob ? blob.y + (random() - 0.5) * 3 * blob.radius : y + (random() - 0.5) * 60;
				movePointer(blob, x, y);
			}
			frame(blob, track, i % 7 ? FRAME : 1 / 30);
		}
	}
	assert.ok(track.area < 0.005, `area error ${track.area}`);
	notes.push(`restless mouse, five boxes: area error ${(track.area * 100).toFixed(3)}%, ` +
		`largest step ${track.jump.toFixed(2)} R0`);
});

test('report: figures and the cost of a frame', () => {
	const blob = createBlob(WIDTH, HEIGHT, seeded(9));
	const start = performance.now();
	for (let i = 0; i < 3000; i += 1) {
		advanceBlob(blob, FRAME);
		blobPath(blob);
	}
	const cost = (performance.now() - start) / 3000;
	assert.ok(cost < 4, `frame ${cost} ms`);
	console.log([...notes, `frame cost ${cost.toFixed(3)} ms (2 substeps and the path)`].join('\n'));
});

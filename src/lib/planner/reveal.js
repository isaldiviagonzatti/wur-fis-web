/** A maize kernel opens a moving window onto the live SVG foodshed. */
import { boundary, CX, CY } from './boundary.js';

const { cos, sin, exp, hypot, min, max, PI } = Math;
const clamp = (x) => min(1, max(0, x));
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

// The standalone experience serves these modules directly, including on static hosting.
const maize = (name) => import(/* @vite-ignore */ `/maize/${name}.js`);

function sizeCanvas(canvas, width, height, budget) {
	const ratio = min(2, devicePixelRatio, Math.sqrt(budget / (width * height)));
	canvas.width = Math.round(width * ratio);
	canvas.height = Math.round(height * ratio);
	return ratio;
}

/** Keep the same dust and film grain behind the map after the kernel disappears. */
export function atmosphere(canvas) {
	const ctx = canvas.getContext('2d');
	const board = canvas.parentElement;
	const motion = matchMedia('(prefers-reduced-motion: reduce)');
	const pointer = { x: 0, y: 0, energy: 0 };
	let pollen, frame, last = 0;
	function paint(now) {
		if (!pollen) return;
		if (!motion.matches) frame = requestAnimationFrame(paint);
		if (now - last < 42 && last && !motion.matches) return;
		last = now;
		const { width, height } = canvas;
		ctx.setTransform(height, 0, 0, height, width / 2, 0);
		const aspect = width / height;
		ctx.clearRect(-aspect / 2, 0, aspect, 1);
		const view = { aspect, center: 0, sy: .5, p: .48, kernel: .38 };
		pointer.energy *= .9;
		for (const front of [false, true]) pollen(ctx, view, now / 1000, pointer, front);
	}
	function resize() {
		sizeCanvas(canvas, board.clientWidth, board.clientHeight, 850000);
		cancelAnimationFrame(frame);
		last = 0;
		paint(performance.now());
	}
	function stir(event) {
		const rect = canvas.getBoundingClientRect();
		pointer.x = (event.clientX - rect.left - rect.width / 2) / rect.height;
		pointer.y = (event.clientY - rect.top) / rect.height;
		pointer.energy = min(.7, pointer.energy + .09);
	}
	const observer = new ResizeObserver(resize);
	observer.observe(board);
	board.addEventListener('pointermove', stir);
	motion.addEventListener('change', resize);
	maize('sky').then(({ grainLayer, airRenderer }) => {
		if (!canvas.isConnected) return;
		board.style.setProperty('--film', grainLayer(Math.random));
		pollen = airRenderer(Math.random).pollen;
		resize();
	}).catch(() => { /* The CSS sky works without the optional texture. */ });
	return () => {
		observer.disconnect();
		cancelAnimationFrame(frame);
		board.removeEventListener('pointermove', stir);
		motion.removeEventListener('change', resize);
	};
}

/** Clip the stage in screen space so the animated edge lands on its exact boundary. */
export function reveal(canvas, finish) {
	const ctx = canvas.getContext('2d');
	const board = canvas.closest('.planner-board');
	const stage = board.querySelector('[data-stage]');
	const ring = stage.querySelector('[data-boundary]');
	const pickup = board.querySelector('[data-place]');
	let dragging = null;
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	let cx, cy, width, height, ratio, radius, edge, threshold, kernel, frame;
	let x, y, tx, ty, held = false, travel = 0, reach = 0, pressure = 0;
	let last = 0, ending = 0, extent = 0, tilt = 0;
	const sparks = Array.from({ length: 58 }, (_, i) => ({
		angle: i * 2.4, distance: 18 + Math.random() * 88, size: .5 + Math.random() * 1.8
	}));

	function schedule() {
		if (!frame) frame = requestAnimationFrame(draw);
	}
	function restAt(px, py) {
		const margin = radius * .7;
		tx = max(margin, min(width - margin, px));
		ty = max(margin, min(height - margin, py));
		pickup.style.left = tx + 'px';
		pickup.style.top = ty + 'px';
	}
	function measure() {
		const rect = canvas.getBoundingClientRect();
		width = rect.width;
		height = rect.height;
		ratio = sizeCanvas(canvas, width, height, 2200000);
		const matrix = ring.getScreenCTM();
		const middle = new DOMPoint(CX, CY).matrixTransform(matrix);
		cx = middle.x - rect.left;
		cy = middle.y - rect.top;
		radius = min(67, width * .125, height * .093);
		threshold = min(245, width * .29, height * .32);
		edge = boundary.map(([u, v]) => {
			const p = new DOMPoint(u, v).matrixTransform(matrix);
			const dx = p.x - middle.x, dy = p.y - middle.y;
			const r = hypot(dx, dy);
			return { dx, dy, ux: dx / r, uy: dy / r };
		});
		pickup.style.width = pickup.style.height = radius * 1.65 + 'px';
		if (!held && dragging === null) {
			restAt(tx ?? width * .26, ty ?? height * (width < height ? .27 : .32));
			x = tx;
			y = ty;
		}
		schedule();
	}
	function grab(event) {
		if (held || !event.isPrimary || event.button !== 0) return;
		const rect = canvas.getBoundingClientRect();
		dragging = {
			id: event.pointerId,
			offsetX: tx - (event.clientX - rect.left),
			offsetY: ty - (event.clientY - rect.top)
		};
		canvas.dataset.dragging = '';
		canvas.setPointerCapture(event.pointerId);
		schedule();
	}
	function release() {
		dragging = null;
		delete canvas.dataset.dragging;
		if (!held) {
			restAt(tx, ty);
			schedule();
		}
	}
	function place(px = cx, py = cy) {
		held = true;
		canvas.dataset.held = '';
		// Start measuring the sweep at the actual pointer position on entry.
		tx = px;
		ty = py;
		schedule();
	}
	function keyboard(event) {
		if (ending) return;
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			if (!held) place();
			else finish();
			return;
		}
		const step = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }[event.key];
		if (!held || !step) return;
		event.preventDefault();
		const stride = threshold * .32;
		push(max(0, min(width, tx + step[0] * stride)), max(0, min(height, ty + step[1] * stride)), true);
	}
	function follow(event) {
		if (ending || !event.isPrimary || (event.pointerType === 'touch' && !event.buttons)) return;
		const rect = canvas.getBoundingClientRect();
		let px = event.clientX - rect.left, py = event.clientY - rect.top;
		if (!held) {
			if (dragging?.id !== event.pointerId) return;
			px += dragging.offsetX;
			py += dragging.offsetY;
			// A fast drag can cross the whole ring between two pointer events.
			const dx = px - tx, dy = py - ty;
			const along = clamp(((cx - tx) * dx + (cy - ty) * dy) / max(1, dx * dx + dy * dy));
			const hit = hypot(tx + dx * along - cx, ty + dy * along - cy) <= radius;
			tx = px;
			ty = py;
			if (hit) place(event.clientX - rect.left, event.clientY - rect.top);
			else schedule();
			return;
		}
		if (event.type === 'pointerdown') canvas.setPointerCapture(event.pointerId);
		push(px, py, event.type === 'pointermove');
	}
	function push(px, py, moved) {
		const distance = hypot(px - cx, py - cy);
		// Pressure is strongest on the approached side. Changing direction also opens space.
		if (moved) travel += hypot(px - tx, py - ty);
		tx = px;
		ty = py;
		const progress = clamp(travel / (threshold * (reduced ? 3.35 : 4.5)));
		reach = .5 * clamp(distance / threshold) + .5 * progress;
		if (progress === 1 || (reduced && distance > threshold * .8)) {
			if (reduced) return finish();
			ending = performance.now();
		}
		schedule();
	}
	function draw(now) {
		frame = 0;
		// Cap the idle kernel on high-refresh screens. Follow a gesture at full speed.
		if (!held && dragging === null && !reduced && now - last < 31) return schedule();
		const dt = min(60, now - last);
		last = now;
		const t = reduced ? 0 : now / 1000;
		const close = ending ? ease((now - ending) / 960) : 0;
		if (close === 1) return finish();
		const move = reduced ? 1 : 1 - exp(-dt / (dragging !== null ? 28 : 59));
		tilt += (clamp((tx - x) / 55 + .5) - .5 - tilt) * move;
		x += (tx + (width * .11 - tx) * close - x) * move;
		y += (ty + (height - 110 - ty) * close - y) * move;
		pressure += (reach - pressure) * (reduced ? 1 : 1 - exp(-dt / 130));
		extent += ((held ? .1 + .68 * pressure : 0) - extent) * (reduced ? 1 : 1 - exp(-dt / 165));
		const distance = max(1, hypot(x - cx, y - cy));
		const base = radius * (1 + .035 * sin(1.7 * t));
		const path = held && edge.map(({ dx, dy, ux, uy }, i) => {
			const dot = ((x - cx) * ux + (y - cy) * uy) / distance;
			const push = pressure * (.52 * exp(3.2 * (dot - 1)) - .19);
			const wave = pressure * .034 * sin(i * 6 * PI / edge.length - 2 * t);
			const weight = close + (1 - close) * clamp(extent + push + wave);
			const a = cx + ux * base * (1 - weight) + dx * weight;
			const b = cy + uy * base * (1 - weight) + dy * weight;
			return a.toFixed(1) + ' ' + b.toFixed(1);
		});
		const outline = new Path2D(held ? 'M' + path.join('L') + 'Z' : '');
		if (held) {
			stage.style.clipPath = 'path("M' + path.join('L') + 'Z")';
			stage.style.opacity = ease(extent * 7 + close);
		} else {
			outline.arc(cx, cy, base, 0, PI * 2);
		}
		ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
		ctx.clearRect(0, 0, width, height);
		const glow = ctx.createRadialGradient(x, y, 0, x, y, base * 3.8);
		glow.addColorStop(0, '#ffbe50bc');
		glow.addColorStop(.24, '#ff7d3655');
		glow.addColorStop(1, '#ed455200');
		ctx.globalAlpha = (1 - close) * (1 - extent * .8);
		ctx.fillStyle = glow;
		ctx.fillRect(x - base * 4, y - base * 4, base * 8, base * 8);
		ctx.globalAlpha = 1;
		if (!held && dragging !== null) {
			ctx.fillStyle = '#ffcb7324';
			ctx.fill(outline);
		}
		ctx.strokeStyle = '#fff1c8';
		ctx.lineWidth = 1.35;
		ctx.setLineDash([4, 6]);
		ctx.lineDashOffset = -t * 3 * (1 - close);
		ctx.stroke(outline);
		for (const spark of sparks) {
			const a = spark.angle + t * .18;
			const d = (base * .15 + spark.distance * .62) * (1 + close * 1.7);
			ctx.globalAlpha = (1 - close) * (.5 + .4 * sin(t + spark.angle));
			ctx.fillStyle = '#ffe29a';
			ctx.beginPath();
			ctx.arc(x + cos(a) * d, y + sin(a) * d * (.48 + close) - cos(a) * d * .4,
				spark.size * (.65 + close), 0, 2 * PI);
			ctx.fill();
		}
		if (kernel) {
			ctx.globalAlpha = 1;
			ctx.setTransform(canvas.height, 0, 0, canvas.height, x * ratio, (y + 4 * sin(1.5 * t)) * ratio);
			kernel(ctx, (base * (1.13 - extent * .65) * (1 - close) + 32 * close) / height,
				-.46 + .25 * sin(t * .7) + tilt * 1.3, -.15 + .1 * cos(t * .84), -.25 + .16 * sin(t * .51));
		}
		ctx.globalAlpha = 1;
		if (!reduced) schedule();
	}
	const observer = new ResizeObserver(measure);
	observer.observe(canvas);
	measure();
	maize('kernel').then(({ kernelRenderer }) => {
		if (!canvas.isConnected) return;
		kernel = kernelRenderer();
		schedule();
	}).catch(() => { if (canvas.isConnected) finish(); });
	const events = new AbortController();
	const options = { signal: events.signal };
	pickup.addEventListener('pointerdown', grab, options);
	pickup.addEventListener('keydown', keyboard, options);
	pickup.addEventListener('click', event => {
		if (!event.detail && !held) place();
	}, options);
	canvas.addEventListener('pointermove', follow, options);
	canvas.addEventListener('pointerdown', follow, options);
	canvas.addEventListener('lostpointercapture', release, options);
	return () => {
		observer.disconnect();
		cancelAnimationFrame(frame);
		events.abort();
		stage.style.removeProperty('clip-path');
		stage.style.removeProperty('opacity');
	};
}

/** Let the kernel turn in the hand, then hover at its new position. */
export function floatingGrain(button) {
	const canvas = button.querySelector('canvas');
	const ctx = canvas.getContext('2d');
	const board = button.parentElement.querySelector('[data-stage]');
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	let kernel, drag, yaw = -.46, pitch = -.15, frame, last = 0;
	let x = board.clientWidth * .11, y = board.clientHeight - 110;
	let parked = true;

	function place(left, top) {
		x = max(29, min(board.clientWidth - 29, left));
		y = max(29, min(board.clientHeight - 29, top));
		button.style.left = x + 'px';
		button.style.top = y + 'px';
	}
	function draw(now) {
		if (!reduced) frame = requestAnimationFrame(draw);
		if (!kernel || (!drag && !reduced && now - last < 55)) return;
		last = now;
		const t = reduced || drag ? 0 : now / 1000;
		ctx.resetTransform();
		ctx.clearRect(0, 0, 112, 112);
		ctx.setTransform(112, 0, 0, 112, 56, 56 + 6 * sin(t * 1.5));
		kernel(ctx, 32 / 56, yaw + .24 * sin(t * .7), pitch, -.25 + .16 * sin(t * .51));
	}
	function move(event) {
		if (drag?.id !== event.pointerId) return;
		const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
		parked = false;
		place(x + dx, y + dy);
		yaw += dx / 60;
		pitch -= dy / 65;
		drag.x = event.clientX;
		drag.y = event.clientY;
		if (reduced) draw(0);
	}
	const events = new AbortController();
	const listen = (type, handler) => button.addEventListener(type, handler, { signal: events.signal });
	listen('pointerdown', event => {
		if (!event.isPrimary || event.button !== 0) return;
		button.setPointerCapture(event.pointerId);
		drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
	});
	listen('pointermove', move);
	listen('lostpointercapture', () => { drag = null; });
	listen('keydown', event => {
		const step = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }[event.key];
		if (!step) return;
		event.preventDefault();
		parked = false;
		place(x + step[0] * 16, y + step[1] * 16);
	});
	listen('click', () => {
		yaw += .4;
		if (reduced) draw(0);
	});
	const observer = new ResizeObserver(() => {
		if (parked) place(board.clientWidth * .11, board.clientHeight - 110);
		else place(x, y);
	});
	observer.observe(board);
	place(x, y);
	maize('kernel').then(({ kernelRenderer }) => {
		if (!button.isConnected) return;
		kernel = kernelRenderer();
		draw(performance.now());
	}).catch(() => { button.hidden = true; });
	return () => {
		events.abort();
		observer.disconnect();
		cancelAnimationFrame(frame);
	};
}

/** Run one continuous maize scene, from a spinning kernel to wind in the canopy. */
import { fieldRenderer } from './field.js';
import { kernelRenderer } from './kernel.js';
import { airRenderer, grainLayer } from './sky.js';

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const pull = document.querySelector('#pull');
const hint = document.querySelector('#gesture');
const footer = document.querySelector('footer');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const { min, max, sin, cos, exp, PI } = Math;
const clamp = (n, low = 0, high = 1) => max(low, min(high, n));
let state = 1301;
function random() {
	state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
	return state / 4294967296;
}

const kernel = kernelRenderer();
const field = fieldRenderer(random);
const { sky, pollen } = airRenderer(random);
document.body.style.setProperty('--grain', grainLayer(random));
const pointer = { x: 0, y: .5, energy: 0 };
const gusts = [];
let time = 0, last = 0, next = 0;
let p = 0, target = 0, speed = 0;
let rate = 6;
let yaw = -.46, pitch = -.15, spin = 0, tumble = 0;
let drag, offset = 0, lift = 0, previousHint;
const fieldView = .9;
let width, height, aspect, origin;
let budget = 1450000, slow = 0;

function schedule() {
	if (!next && !document.hidden) next = requestAnimationFrame(render);
}

function resize() {
	const ratio = min(1.7, devicePixelRatio, Math.sqrt(budget / (innerWidth * innerHeight)));
	width = canvas.width = Math.round(innerWidth * ratio);
	height = canvas.height = Math.round(innerHeight * ratio);
	aspect = width / height;
	origin = min(.32, aspect * .55);
	schedule();
}

function camera() {
	const distance = .29 * Math.pow(30, p);
	const focal = .98;
	const horizon = .465 + .92 * (1 - p) ** 2;
	const center = .092 * sin(2 * PI * p) * min(1, aspect) + offset;
	const sy = .457 - p * .158 + lift + .009 * (1-p) * sin(time * 1.18);
	return { aspect, p, center, sy, horizon, distance, focal, kernel: origin * .29 / distance,
		eye: 3.72 - (horizon - sy) * distance / focal + .37 * sin(PI*p), pan: .25 * sin(p * PI) };
}

function controls() {
	const far = p >= fieldView;
	const instruction = far ? 'Sweep to stir the wind' : p < .55 ? 'Drag to turn' : '';
	footer.style.opacity = Math.abs(speed) > .27 ? 0 : 1;
	if (instruction === previousHint) return;
	previousHint = instruction;
	hint.textContent = instruction;
	pull.textContent = far ? 'Return to the grain' : 'Pull back';
	pull.classList.toggle('back', far);
}

function render(now) {
	next = 0;
	const dt = min(.05, (now - last) / 1000);
	last = now;
	if (!reduced.matches || gusts.length) time += dt;
	// A critically damped camera coasts across wheel notches, taps and changes of direction.
	const delta = p - target;
	const v = speed + rate * delta;
	const decay = exp(-rate * dt);
	p = clamp(target + (delta + v * dt) * decay);
	speed = (speed - rate * v * dt) * decay;
	if (reduced.matches || (Math.abs(p - target) < .0002 && Math.abs(speed) < .002)) {
		p = target;
		speed = 0;
	}
	if (!drag) {
		yaw += spin * dt;
		pitch += tumble * dt;
		spin *= exp(-dt * 2.6);
		tumble *= exp(-dt * 3.4);
	}
	const follow = 1 - exp(-dt * 6);
	const weight = (1-p) ** 3;
	const parallax = reduced.matches ? 0 : .035 * weight;
	offset += (pointer.x * parallax - offset) * follow;
	lift += ((pointer.y - .5) * parallax - lift) * follow;
	pointer.energy *= exp(-dt * 2);
	while (gusts.length && time - gusts[0].start > 2.8) gusts.shift();

	if (!reduced.matches && p > .6 && width * height > 550000) {
		slow = dt > .031 ? slow + 1 : max(0, slow - 1);
		if (slow > 8) {
			budget = min(width * height * .74, budget * .7);
			resize();
			slow = 0;
		}
	}
	const view = camera();
	ctx.setTransform(height, 0, 0, height, width / 2, 0);
	sky(ctx, view, time);
	pollen(ctx, view, time, pointer, false);
	if (p < .68) {
		ctx.save();
		// The sunlight catches the same turning object until its edge is lost in the glare.
		ctx.globalAlpha = clamp((.68 - p) / .16);
		ctx.translate(view.center, view.sy);
		kernel(ctx, view.kernel, yaw + .23 * sin(time * .62) + p * 3.2,
			pitch + .09 * cos(time * .84), -.25 + .16 * sin(time * .51) + p * 1.8);
		ctx.restore();
	}
	field(ctx, view, time, gusts);
	pollen(ctx, view, time, pointer, true);
	controls();
	if (!reduced.matches || p !== target || gusts.length) schedule();
}

function travel(value, ease = 6) {
	rate = ease;
	target = clamp(value);
	schedule();
}

function wind(x, y, strength) {
	gusts.push({ x, y, force: strength, start: time });
	if (gusts.length > 12) gusts.shift();
	schedule();
}

function move(event) {
	const x = (event.clientX - innerWidth / 2) / innerHeight, y = event.clientY / innerHeight;
	const dx = x - pointer.x, dy = y - pointer.y;
	pointer.x = x;
	pointer.y = y;
	pointer.energy = min(1, pointer.energy + Math.hypot(dx, dy) * 4);
	if (drag) {
		if (drag.id !== event.pointerId) return;
		if (drag.mode === 'turn') {
			drag.distance += Math.abs(dx) + Math.abs(dy);
			const duration = max(.016, (event.timeStamp - drag.stamp) / 1000);
			yaw += dx * 8;
			pitch += dy * 8;
			spin = clamp(dx * 7 / duration, -10, 10);
			tumble = clamp(dy * 7 / duration, -8, 8);
			drag.stamp = event.timeStamp;
		} else if (drag.mode === 'zoom') travel(target - dy * 1.7);
	}
	if (p > .28 && drag?.mode !== 'zoom' && Math.abs(dx) + Math.abs(dy) > .001) {
		wind(x, y, clamp((dx - dy * .32) * 16, -.9, .9));
	}
	schedule();
}

canvas.addEventListener('pointerdown', event => {
	if (drag) return;
	const view = camera();
	const x = (event.clientX - innerWidth / 2) / innerHeight, y = event.clientY / innerHeight;
	pointer.x = x;
	pointer.y = y;
	const near = Math.hypot(x - view.center, y - view.sy) < max(.088, view.kernel * .7);
	const mode = p < .55 && near ? 'turn' : p >= fieldView && y > .32 ? 'wind' : 'zoom';
	drag = { id: event.pointerId, stamp: event.timeStamp, mode, distance: 0 };
	canvas.setPointerCapture(event.pointerId);
	spin = tumble = 0;
	if (mode === 'wind') wind(x, y, 1.4);
});
canvas.addEventListener('pointermove', move);
canvas.addEventListener('lostpointercapture', event => {
	if (drag?.id !== event.pointerId) return;
	if (drag.mode === 'turn' && (reduced.matches || event.timeStamp - drag.stamp > 100)) spin = tumble = 0;
	if (drag.mode === 'turn' && drag.distance < .01) {
		if (reduced.matches) yaw += .7;
		else spin = pointer.x < 0 ? -9 : 9;
	}
	drag = null;
	schedule();
});
window.addEventListener('wheel', event => {
	if (event.ctrlKey) return;
	event.preventDefault();
	travel(target + event.deltaY * (event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? innerHeight : 1) / 1250);
}, { passive: false });
pull.addEventListener('click', () => travel(p >= fieldView ? 0 : 1, 2.75));
window.addEventListener('keydown', event => {
	if (event.altKey || event.ctrlKey || event.metaKey) return;
	if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
		const direction = event.key === 'ArrowRight' ? 1 : -1;
		if (p < .55) yaw += direction * .32;
		else wind(-direction * aspect * .26, .53, direction * 2.3);
		schedule();
	} else if (event.key === 'ArrowDown') travel(target + .1);
	else if (event.key === 'ArrowUp') travel(target - .1);
	else if (event.key === 'Home') travel(0);
	else if (event.key === 'End') travel(1);
	else if (event.code === 'Space' && event.target !== pull) travel(p >= fieldView ? 0 : 1, 2.75);
	else return;
	event.preventDefault();
});
document.addEventListener('visibilitychange', schedule);
reduced.addEventListener('change', schedule);
window.addEventListener('resize', resize);
resize();

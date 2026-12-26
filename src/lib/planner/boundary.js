/** Shared SVG coordinates for the foodshed, its symbols and the moving edge. */
const CX = 720;
const CY = 316;
const RX = 440;
const RY = 207;

const round = (n) => Math.round(n * 10) / 10;
const radians = (degrees) => (degrees * Math.PI) / 180;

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
const boundary = Array.from({ length: 120 }, (_, i) => onRing(i * 3 - 90));
const RING = `M${boundary.map((point) => point.join(' ')).join(' L')} Z`;

export { CX, CY, round, radians, line, onRing, onOrbit, boundary, RING };

/** Smoothly evaluate circular sweep progress with a positive periodic cubic spline. */
const { floor, PI } = Math;

export function angularCoverage(angle, sectors) {
	const position = ((angle + PI) / (PI * 2)) * sectors.length - .5;
	const first = floor(position);
	const t = position - first;
	const t2 = t * t;
	const t3 = t2 * t;
	const previous = (first + sectors.length - 1) % sectors.length;
	const current = (first + sectors.length) % sectors.length;
	const next = (current + 1) % sectors.length;
	const after = (current + 2) % sectors.length;
	const a = (1 - 3 * t + 3 * t2 - t3) / 6;
	const b = (4 - 6 * t2 + 3 * t3) / 6;
	const c = (1 + 3 * t + 3 * t2 - 3 * t3) / 6;
	const d = t3 / 6;
	return a * sectors[previous] + b * sectors[current] + c * sectors[next] + d * sectors[after];
}

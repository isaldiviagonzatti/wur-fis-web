/** A dent-maize kernel. Cross sections widen from the tip cap to a folded crown. */
const { sin, cos, abs, exp, sqrt, max, min, pow } = Math;
const squash = (v, n) => Math.sign(v) * pow(abs(v), n);
const bump = x => exp(-x * x);
const clamp = x => min(1, max(0, x));

// The front face carries the pale germ. Its shallow ridge follows the pointed base.
function surface(u, v) {
	const h = squash(sin(v), .74);
	const r = pow(max(0, cos(v)), .48);
	const a = squash(sin(u), .77);
	const b = squash(cos(u), .79);
	const t = (1 - h) / 2;
	const width = .465 * r * (1 - .5 * pow(t, 1.65));
	const x = width * a + .055 * h + .013 * sin(5 * h);
	const dent = bump((r * a + .04) * 2.65) * bump(r * b * 2.35) * max(0, h);
	const y = h * .53 - .046 * dent + .018 * r * a * h;
	const g = Math.hypot((a + .055 + .12 * h) / (.43 - h * .13), (h + .58) / .86);
	const face = max(0, b);
	const z = r * (.254 * (1 - .27 * t) + .013 * bump((g - 1) * 5) * face
		- .033 * bump(g * 2) * face + .006 * sin(11 * a + 3 * h) * face) * b;
	const germ = clamp((1.09 - g) * 6) * clamp(face * 2);
	const heart = bump(g * 1.8) * face;
	const cap = clamp((-h - .865 + .025 * sin(u * 7)) * 12);
	const silk = .042 * sin(25 * a + h * 2) + .025 * sin(56 * a + h * 4);
	return [x, y, z, germ, heart, cap, silk];
}

function vertex(u, v) {
	const p = surface(u, v);
	const du = surface(u + .0001, v);
	const dv = surface(u, v + .0001);
	const [ax, ay, az] = du.map((n, i) => n - p[i]);
	const [bx, by, bz] = dv.map((n, i) => n - p[i]);
	const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
	const length = Math.hypot(x, y, z) || 1;
	return [...p, x / length, y / length, z / length];
}

function mesh() {
	const points = [], indices = [];
	const rows = 62, cols = 100;
	for (let j = 0; j <= rows; j++) {
		for (let i = 0; i <= cols; i++) {
			const k = points.length;
			points.push(vertex((i / cols - .5) * 2 * Math.PI, (j / rows - .5) * (Math.PI - .000001)));
			if (i && j) indices.push(k - cols - 2, k - cols - 1, k, k, k - 1, k - cols - 2);
		}
	}
	return { points, indices };
}

// Rasterise only the small kernel, with a depth buffer so it can turn freely on both axes.
function face(a, b, c, size, rgba, depth) {
	const dx = b[0] - a[0], dy = b[1] - a[1], ex = c[0] - a[0], ey = c[1] - a[1];
	const area = dx * ey - dy * ex;
	if (area >= -.00001) return;
	const top = Math.ceil(min(a[1], b[1], c[1])), bottom = max(a[1], b[1], c[1]);
	const left = Math.ceil(min(a[0], b[0], c[0])), right = max(a[0], b[0], c[0]);
	for (let y = top; y <= bottom; y++) {
		for (let x = left; x <= right; x++) {
			const u = ((x - a[0]) * ey - (y - a[1]) * ex) / area;
			const v = ((y - a[1]) * dx - (x - a[0]) * dy) / area;
			const w = 1 - u - v;
			if (min(u, v, w) < -.00001) continue;
			const z = w * a[2] + u * b[2] + v * c[2];
			const pixel = y * size + x;
			if (depth[pixel] > z) continue;
			depth[pixel] = z;
			const p = pixel * 4;
			for (let i = 0; i < 3; i++) rgba[p + i] = w * a[i+3] + u * b[i+3] + v * c[i+3];
			rgba[p + 3] = 255;
		}
	}
}

export function kernelRenderer() {
	const { points, indices } = mesh();
	const projected = points.map(() => new Float32Array(6));
	const canvas = document.createElement('canvas');
	const ctx = canvas.getContext('2d');
	let frame, depth;
	return (target, diameter, yaw, pitch, roll) => {
		const size = 32 * Math.ceil(min(512, max(64, diameter * target.canvas.height * 1.74)) / 32);
		if (!frame || frame.width !== size) {
			canvas.width = canvas.height = size;
			frame = ctx.createImageData(size, size);
			depth = new Float32Array(size * size);
		}
		depth.fill(-1);
		frame.data.fill(0);
		const cy = cos(yaw), sy = sin(yaw), cp = cos(pitch), sp = sin(pitch);
		const cr = cos(roll), sr = sin(roll);
		const scale = size * .72;
		for (let i = 0; i < points.length; i++) {
			const [x, y, z, germ, heart, cap, silk, nx, ny, nz] = points[i];
			const a = cy * x + sy * z, b = cy * z - sy * x, c = cp * y - sp * b;
			const p = projected[i];
			p[0] = size / 2 + scale * (cr * a - sr * c);
			p[1] = size / 2 - scale * (sr * a + cr * c);
			p[2] = sp * y + cp * b;
			const m = cy * nx + sy * nz, n = cy * nz - sy * nx, q = cp * ny - sp * n;
			const lx = cr * m - sr * q, ly = sr * m + cr * q, lz = max(0, sp * ny + cp * n);
			const key = clamp(-.58 * lx + .68 * ly + .43 * lz);
			const shine = pow(clamp(-.36 * lx + .43 * ly + .828 * lz), 42);
			const rim = pow(1 - lz, 3);
			const light = clamp(.31 + .57 * key + .41 * y + silk * .65 + .22 * rim);
			const glint = shine * 124 + rim * 68;
			p[3] = 210 + 78 * light + glint - 46 * cap + 34 * germ;
			p[4] = 61 + 169 * light + glint + germ * (71 - 45 * heart) + cap * 46;
			p[5] = 16 + 52 * light * light + glint + germ * (98 - 66 * heart) + 77 * cap + 39 * (1 - key);
		}
		for (let i = 0; i < indices.length; i += 3) {
			face(projected[indices[i]], projected[indices[i+1]], projected[indices[i+2]], size, frame.data, depth);
		}
		ctx.putImageData(frame, 0, 0);
		const side = diameter / .72;
		target.drawImage(canvas, -side / 2, -side / 2, side, side);
	};
}

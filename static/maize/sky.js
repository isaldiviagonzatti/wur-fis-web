/** A single atmosphere with a horizon, solar wash and drifting airborne pollen. */
const { cos, sin, exp, PI, min } = Math;

function glow(ctx, x, y, radius, stops) {
	const wash = ctx.createRadialGradient(x, y, 0, x, y, radius);
	for (const [t, color] of stops) wash.addColorStop(t, color);
	ctx.fillStyle = wash;
	ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

export function grainLayer(random) {
	const tile = document.createElement('canvas');
	tile.width = tile.height = 256;
	const ctx = tile.getContext('2d');
	const texture = ctx.createImageData(256, 256);
	for (let i = 0; i < texture.data.length; i += 4) {
		const level = random() > .5 ? 255 : 0;
		texture.data[i] = texture.data[i+1] = texture.data[i+2] = level;
		texture.data[i+3] = random() * 20;
	}
	ctx.putImageData(texture, 0, 0);
	return 'url(' + tile.toDataURL() + ')';
}

export function airRenderer(random) {
	const dust = Array.from({length: 630}, () => ({
		x: random() * 2 - 1, y: random() - .5,
		depth: .15 + random() ** 2 * 1.7, a: random() * PI * 2, size: random() ** 5
	}));
	const bands = Array.from({length: 12}, () => ({
		x: random() * 2 - 1, y: random() * .28, width: .12 + random() * .41, a: random() * 5
	}));

	function sky(ctx, camera, time) {
		const { aspect, center, sy, horizon, p, kernel } = camera;
		const sky = ctx.createLinearGradient(0, horizon - 1.12, 0, horizon + .035);
		for (const [offset, color] of [[0,'#111430'],[.28,'#372750'],[.48,'#635281'],[.69,'#bb7894'],[.83,'#f49b87'],[.945,'#ffcb8c'],[1,'#ffdc9a']]) {
			sky.addColorStop(offset, color);
		}
		ctx.fillStyle = sky;
		ctx.fillRect(-aspect / 2, 0, aspect, 1);
		glow(ctx, center, sy, .72, [[0,'#ff9730b8'],[.17,'#ff714f5f'],[.49,'#f64a3820'],[1,'#ff7b4100']]);
		if (p > .12) {
			ctx.save();
			ctx.globalAlpha = min(1, (p - .12) * 2);
			for (const band of bands) {
				const x = band.x + .017 * sin(time * .1 + band.a);
				const y = horizon - band.y;
				ctx.beginPath();
				ctx.moveTo(x - band.width, y);
				ctx.bezierCurveTo(x + band.width * .1, y - .005, x, y - .042, x + band.width * .22, y - .022);
				ctx.bezierCurveTo(x + band.width * .5, y - .016, x + band.width * .8, y - .004, x + band.width, y - .004);
				ctx.quadraticCurveTo(x, y + .009, x - band.width, y);
				ctx.fillStyle = '#ffdbac35';
				ctx.fill();
			}
			ctx.restore();
		}
		glow(ctx, center, sy, kernel * .96 + p * .22, [[0,'#fff6b8'],[.22,'#ffbb4b9e'],[.52,'#ff843429'],[1,'#ff454000']]);
		const sun = .067 * p ** 2;
		ctx.beginPath();
		ctx.arc(center, sy, sun, 0, PI * 2);
		ctx.fillStyle = '#fff5ae';
		ctx.fill();
	}

	function pollen(ctx, camera, time, pointer, front) {
		const { aspect, p, center, sy } = camera;
		for (const mote of dust) {
			if ((mote.depth < .45) !== front) continue;
			const z = mote.depth + p * .55;
			const wobble = .014 * sin(mote.a + time * .64);
			let x = (mote.x + wobble) / z + center;
			let y = (mote.y + wobble * .4) / z + sy;
			if (x < -aspect/2 || x > aspect/2 || y < 0 || y > 1) continue;
			const dx = x - pointer.x, dy = y - pointer.y;
			const flow = exp(-24 * (dx*dx + dy*dy)) * pointer.energy;
			x += (dx - dy * .64) * flow;
			y += (dy + dx * .64) * flow;
			const r = (.00058 + mote.size * .0019) / z;
			ctx.globalAlpha = (.59 + .4 * sin(mote.a + time)) * (front ? .58 : .87);
			ctx.fillStyle = mote.size > .63 ? '#fff1aa' : '#ffe5cc';
			ctx.beginPath();
			ctx.ellipse(x, y, r, r * .66, time * .3 + mote.a, 0, PI * 2);
			ctx.fill();
		}
		// In the close view a few seeds of light pass behind the kernel and reappear in front.
		const radius = camera.kernel;
		for (let i = 0; i < 95; i++) {
			const mote = dust[i];
			const phase = mote.a + time * (.13 + mote.size * .45) + pointer.energy * .3;
			if ((sin(phase) > 0) !== front) continue;
			const orbit = radius * (.86 + mote.x * .58 + pointer.energy * .2);
			const x = orbit * cos(phase);
			const y = -x * .42 + orbit * .26 * sin(phase) + radius * mote.y * .32;
			ctx.globalAlpha = min(1, (1-p) ** 4) * (.35 + .5 * sin(phase + i) ** 2);
			ctx.fillStyle = i % 4 ? '#ffcc73' : '#fffad6';
			ctx.beginPath();
			ctx.arc(center + x, sy + y, (.0006 + .0015 * mote.size) * (1 + pointer.energy), 0, PI * 2);
			ctx.fill();
		}
		ctx.globalAlpha = 1;
	}
	return { sky, pollen };
}

/** Perspective maize rows. Stalks bend above fixed roots, leaves lag behind the wave. */
const { sin, cos, abs, exp, max, PI } = Math;

function planted(random) {
	const height = 2.08 + random() * .51;
	const leaves = [];
	const side = random() < .5 ? 1 : -1;
	for (let i = 0; i < 10; i++) {
		const length = (.68 + random() * .3) * (1 - .13 * max(0, i - 6));
		leaves.push({
			side: i % 2 ? side : -side,
			joint: .19 + .066 * i + random() * .022,
			span: length * (.38 + .62 * random()) * (1 - .14 * max(0,i - 7)),
			rise: length * (.17 + .045 * i + random() * .19),
			fall: length * (.68 - .068 * i + .34 * random()),
			width: (.055 + random() * .048) * (1 - .14 * max(0, i - 6)),
			fold: random() * .44 + .24
		});
	}
	return { height, leaves, phase: random() * PI * 2, lean: (random() - .5) * .23, tone: random() };
}

function pigment(distance, shade, sun) {
	const haze = 1 - exp(-max(0, distance - 2) * .095);
	const ink = (r,g,b) => 'rgb(' + [
		r * (1 - haze) + (223 + 23 * sun) * haze,
		g * (1 - haze) + (130 + 49 * sun) * haze,
		b * (1 - haze) + (132 - 24 * sun) * haze
	].map(Math.round).join(',') + ')';
	const light = shade * .85 + sun * .52;
	return [
		ink(9 + 12 * light, 20 + 36 * light, 40 + 27 * light),
		ink(12 + 19 * light, 40 + 58 * light, 55 + 34 * light),
		ink(28 + 54 * light, 72 + 57 * light, 80 + 18 * light),
		ink(81 + 106 * light, 116 + 63 * light, 112 + 10 * light),
		ink(156 + 80 * light, 87 + 66 * light, 61 + 23 * light),
		ink(255, 188 + 46 * light, 104 + 24 * light)
	];
}

function leaf(ctx, blade, y, x, wave, colors, detail, high) {
	const side = blade.side;
	const w = blade.width;
	const dx = side * blade.span + wave * .17;
	const dy = blade.fall - blade.rise + side * wave * .15;
	const u = side * blade.span * .28 + wave * .11;
	const v = -blade.rise * 1.35;
	const m = dx * (.78 + blade.fold * .37);
	const n = -blade.rise * .79 - wave * side * .11;
	const crest = w * blade.fold;
	ctx.beginPath();
	ctx.moveTo(x, y);
	ctx.bezierCurveTo(x + u, y + v - crest, x + m, y + n - w, x + dx, y + dy);
	ctx.bezierCurveTo(x + m - side*w, y + n + w, x + u - side*w, y + v + crest, x, y);
	ctx.fillStyle = colors[high ? 1 : 0];
	ctx.fill();
	if (!detail) return;
	ctx.beginPath();
	ctx.moveTo(x, y);
	ctx.bezierCurveTo(x + u, y + v - crest, x + m, y + n - w, x + dx, y + dy);
	ctx.bezierCurveTo(x + m, y + n + w * .23, x + u, y + v, x, y);
	ctx.fillStyle = colors[high ? 2 : 1];
	ctx.fill();
	if (detail === 2) {
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.bezierCurveTo(x + u, y + v - crest, x + m, y + n - w, x + dx, y + dy);
		ctx.strokeStyle = colors[high ? 3 : 2];
		ctx.lineWidth = .004;
		ctx.stroke();
	}
}

// Each panicle turns at the top joint. Its fine branches do not need rebuilding as it swings.
function panicle(phase, count) {
	const stalks = new Path2D();
	const anthers = new Path2D();
	for (let j = -count; j <= count; j++) {
		const tip = j / count;
		const dx = tip * (.13 + .046 * cos(j + phase));
		const dy = -.38 + abs(tip) * .19 + .044 * sin(phase + j);
		const base = .045 * sin(j * 3);
		stalks.moveTo(0, base + .025);
		stalks.quadraticCurveTo(dx * .27, dy * .64, dx, dy);
		for (let k = 2; k < 15; k += count > 3 ? 1 : 2) {
			const t = k / 15;
			const a = dx * t * (.54 + .46 * t);
			const b = base * (1 - t) ** 2 + dy * t * (1.28 - .28 * t);
			const d = (k % 2 ? 1 : -1) * (.009 + .006 * sin(k + phase));
			anthers.moveTo(a, b);
			anthers.lineTo(a + d, b - .018);
			anthers.lineTo(a + d * .48, b + .004);
		}
	}
	return { stalks, anthers };
}

function tassel(ctx, x, y, angle, colors, detail, item) {
	const { stalks, anthers } = item.panicle ??= panicle(item.phase, detail ? 5 : 3);
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(angle);
	ctx.strokeStyle = colors[4];
	ctx.lineWidth = .006;
	ctx.stroke(stalks);
	ctx.fillStyle = colors[5];
	ctx.fill(anthers);
	ctx.restore();
}

function plant(ctx, item, wind, ripple, colors, detail) {
	const { height, leaves, lean, phase } = item;
	const bend = lean + wind;
	const top = height - .33;
	ctx.beginPath();
	ctx.moveTo(-.022, 0);
	ctx.quadraticCurveTo(-.026, -top * .56, bend - .006, -top);
	ctx.lineTo(bend + .006, -top);
	ctx.quadraticCurveTo(.026, -top * .56, .022, 0);
	ctx.fillStyle = colors[1];
	ctx.fill();
	tassel(ctx, bend, -top, .9 * bend, colors, detail, item);
	for (let i = detail ? 0 : 3; i < leaves.length; i++) {
		const blade = leaves[i];
		const f = blade.joint * height / top;
		leaf(ctx, blade, -blade.joint * height, bend * f * f,
			wind + ripple * sin(i * 3.7 + phase), colors, detail, i >= 5);
	}
}

// The rows behind the moving canopy are painted once, in strips. Each strip still
// has its own perspective, wind phase and pace as the eye travels above the field.
function distantRow(random, z) {
	const resolution = z < -6 ? 34 : z < -1 ? 66 : 115;
	const span = 15;
	const canvas = document.createElement('canvas');
	canvas.width = resolution * span;
	canvas.height = resolution * 3;
	const ctx = canvas.getContext('2d');
	ctx.translate(0, canvas.height);
	ctx.scale(resolution, resolution);
	for (let i = 0; i < 27; i++) {
		const item = planted(random);
		const x = (i + random() * .6) * span / 27;
		const colors = pigment(7.5 - z, item.tone, .4);
		for (const at of [x, x < 1 ? x + span : x - span]) {
			if (at < -1 || at > span + 1) continue;
			ctx.save();
			ctx.translate(at, 0);
			plant(ctx, item, .08 * sin(i), .15, colors, 1);
			ctx.restore();
		}
	}
	return { canvas, span, z };
}

function gustAt(gusts, x, y, time) {
	let impulse = 0;
	for (const gust of gusts) {
		const age = time - gust.start;
		const dist = Math.hypot(x - gust.x, (y - gust.y) * .55);
		const wave = age - dist * .8;
		if (wave < 0) continue;
		impulse += gust.force * exp(-wave * 3.8 - dist * 1.8) * sin(8 * wave) * 1.75;
	}
	return Math.tanh(impulse);
}

export function fieldRenderer(random) {
	const bands = [-22, -13, -8, -5, -2.7, -1.2, 0].map(z => distantRow(random, z));
	const plants = [];
	for (const z of [1.3, 2.55, 3.65, 4.5, 5.48, 6.35]) {
		const ahead = z > 4;
		const count = ahead ? 10 : 18;
		for (let i = -count; i <= count; i++) {
			const item = planted(random);
			item.x = (i + random() * (ahead ? .55 : .64)) * (ahead ? .62 : .63);
			item.z = z + random() * (ahead ? .18 : .27);
			item.colors = pigment(8.7 - z, item.tone, exp(-abs(item.x)));
			plants.push(item);
		}
	}

	return (ctx, camera, time, gusts) => {
		const { aspect, focal, horizon, eye, distance, center, pan } = camera;
		if (horizon > 1.2) return;
		const ground = ctx.createLinearGradient(0, horizon, 0, horizon + .4);
		ground.addColorStop(0, '#ffdc9a');
		ground.addColorStop(.15, '#b57579');
		ground.addColorStop(.53, '#393052');
		ground.addColorStop(1, '#09192b');
		ctx.fillStyle = ground;
		ctx.fillRect(-aspect / 2, horizon, aspect, 1);
		for (const { canvas, span, z } of bands) {
			const depth = distance - z;
			if (depth <= 0) continue;
			const scale = focal / depth;
			const y = horizon + (eye - 3) * scale;
			if (y > 1) continue;
			const sway = .094 * sin(time * 1.6 + z) + .36 * gustAt(gusts, 0, horizon, time);
			const dx = center + (sway - pan - span * .5) * scale;
			const w = span * scale;
			for (let x = dx + Math.floor((-aspect/2 - dx) / w) * w; x < aspect/2; x += w) {
				ctx.drawImage(canvas, x, y, w + .001, 3 * scale);
			}
		}

		for (const item of plants) {
			const depth = distance - item.z;
			if (depth < .03) continue;
			const scale = focal / depth;
			const x = center + (item.x - pan) * scale;
			const y = horizon + eye * scale;
			if (abs(x) > aspect / 2 + scale * 1.45 || y - 2.8 * scale > 1) continue;
			const top = y - item.height * scale;
			const impulse = gustAt(gusts, x, top, time);
			const sway = .085 * sin(time * 1.45 + item.x * 1.26 + item.z * .75)
				+ .052 * sin(time * 2.32 + item.phase) + .065;
			const wind = sway + .61 * impulse;
			ctx.save();
			ctx.translate(x, y);
			ctx.scale(scale, scale);
			plant(ctx, item, wind, .17 + abs(wind) * .29, item.colors, item.z < 4 ? 0 : 2);
			ctx.restore();
		}
	};
}

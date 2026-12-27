<!-- The ink blob behind the home headline; its physics is in foodshed-blob.js. -->
<script>
	import { untrack } from 'svelte';
	import {
		advanceBlob,
		blobPath,
		createBlob,
		movePointer,
		releasePointer,
		resizeBlob
	} from '$lib/foodshed-blob.js';

	let pathData = $state.raw('');
	let layout = $state.raw({ width: 0, height: 0, visible: false });

	function attachContour(svg) {
		const hero = svg.parentElement;
		if (!hero) return;

		const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
		let animationFrame = 0;
		let heroIsVisible = true;
		let lastFrame = 0;
		let blob = null;
		let size = { width: 0, height: 0, visible: false };

		function render() {
			pathData = blobPath(blob);
		}

		function stopFrames() {
			if (animationFrame) cancelAnimationFrame(animationFrame);
			animationFrame = 0;
			// The next frame starts afresh, so a pause is not replayed.
			lastFrame = 0;
		}

		function scheduleFrame() {
			if (animationFrame || reduceMotion.matches) return;
			if (!size.visible || !heroIsVisible || document.hidden) return;
			animationFrame = requestAnimationFrame((now) => {
				animationFrame = 0;
				if (lastFrame) {
					advanceBlob(blob, (now - lastFrame) / 1000);
					render();
				}
				lastFrame = now;
				scheduleFrame();
			});
		}

		function measure() {
			const { width, height } = hero.getBoundingClientRect();
			if (width === size.width && height === size.height) return;
			size = { width, height, visible: width > 0 && height > 0 };
			layout = size;

			if (!size.visible) {
				stopFrames();
				pathData = '';
				return;
			}
			if (blob) resizeBlob(blob, width, height);
			else blob = createBlob(width, height);
			render();
			scheduleFrame();
		}

		function handlePointerMove(event) {
			if (!size.visible || reduceMotion.matches || event.pointerType === 'touch') return;
			const heroRect = hero.getBoundingClientRect();
			movePointer(blob, event.clientX - heroRect.left, event.clientY - heroRect.top);
		}

		function handlePointerLeave() {
			if (blob) releasePointer(blob);
		}

		function handleMotionChange() {
			stopFrames();
			handlePointerLeave();
			scheduleFrame();
		}

		function handleVisibilityChange() {
			if (document.hidden) stopFrames();
			else scheduleFrame();
		}

		const resizeObserver = new ResizeObserver(measure);
		resizeObserver.observe(hero);
		const intersectionObserver = new IntersectionObserver(([entry]) => {
			heroIsVisible = entry.isIntersecting;
			if (heroIsVisible) scheduleFrame();
			else stopFrames();
		});
		intersectionObserver.observe(hero);
		hero.addEventListener('pointermove', handlePointerMove);
		hero.addEventListener('pointerleave', handlePointerLeave);
		window.addEventListener('resize', measure);
		reduceMotion.addEventListener('change', handleMotionChange);
		document.addEventListener('visibilitychange', handleVisibilityChange);
		untrack(measure);

		return () => {
			stopFrames();
			resizeObserver.disconnect();
			intersectionObserver.disconnect();
			hero.removeEventListener('pointermove', handlePointerMove);
			hero.removeEventListener('pointerleave', handlePointerLeave);
			window.removeEventListener('resize', measure);
			reduceMotion.removeEventListener('change', handleMotionChange);
			document.removeEventListener('visibilitychange', handleVisibilityChange);
		};
	}
</script>

<svg
	{@attach attachContour}
	class="foodshed-contour"
	data-foodshed-contour
	viewBox={`0 0 ${layout.width} ${layout.height}`}
	style:visibility={layout.visible ? 'visible' : 'hidden'}
	aria-hidden="true"
	focusable="false"
>
	<path class="foodshed-contour__path" d={pathData || 'M 0 0'} />
</svg>

<style>
	.foodshed-contour {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		z-index: 0;
		overflow: visible;
		color: var(--brand-accent);
		opacity: 0.7;
		pointer-events: none;
	}

	/* Light mode's page is mid slate, and its headline dark, so there the shape is white. */
	:global(html:not(.dark)) .foodshed-contour {
		color: var(--brand-foreground);
		opacity: 0.78;
	}

	.foodshed-contour__path {
		fill: currentColor;
		fill-rule: evenodd;
		stroke: none;
	}
</style>

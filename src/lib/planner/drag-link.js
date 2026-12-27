/**
 * Dragging an indicator chip onto a part of the picture, with pointer events so
 * mouse and pen can grab the card and touch can use the handle without
 * preventing ordinary swipes along the library shelf. A press that moves less than
 * START_AFTER pixels stays an ordinary click. The handlers are told where the
 * pointer is (`move`), what it was released on (`drop`), and of a cancelled
 * drag (`end`); a part is the element id of the closest [data-part].
 */

const START_AFTER = 6;

export function partAt(x, y) {
	const part = document.elementFromPoint(x, y)?.closest('[data-part], [data-art]');
	return part?.getAttribute('data-part') ?? part?.getAttribute('data-art') ?? null;
}

// The click that ends a drag on the chip itself must not count as a click.
function swallowClick() {
	const stop = (event) => {
		event.preventDefault();
		event.stopPropagation();
	};
	window.addEventListener('click', stop, { capture: true, once: true });
	setTimeout(() => window.removeEventListener('click', stop, { capture: true }));
}

/** Attachment that makes the element drag the card `ref`. */
export function dragLink(ref, { move, drop, end }) {
	return (node) => {
		function press(event) {
			if (event.button !== 0 || !event.isPrimary) return;
			if (event.pointerType === 'touch' && !event.target.closest('[data-drag-handle]')) return;
			const start = { x: event.clientX, y: event.clientY, pointer: event.pointerId };
			const listening = new AbortController();
			let dragging = false;

			function stop() {
				listening.abort();
				document.documentElement.classList.remove('planner-dragging');
			}

			function cancel() {
				stop();
				if (dragging) end();
			}

			function follow(moved) {
				if (moved.pointerId !== start.pointer) return;
				const { clientX: x, clientY: y } = moved;
				if (!dragging) {
					if (Math.hypot(x - start.x, y - start.y) < START_AFTER) return;
					dragging = true;
					document.documentElement.classList.add('planner-dragging');
					window.getSelection()?.removeAllRanges();
				}
				move(ref, x, y, partAt(x, y));
			}

			function release(released) {
				if (released.pointerId !== start.pointer) return;
				stop();
				if (!dragging) return;
				swallowClick();
				drop(ref, partAt(released.clientX, released.clientY));
			}

			function escape(pressed) {
				if (pressed.key !== 'Escape' || !dragging) return;
				pressed.preventDefault();
				pressed.stopPropagation();
				cancel();
			}

			const options = { signal: listening.signal };
			window.addEventListener('pointermove', follow, options);
			window.addEventListener('pointerup', release, options);
			window.addEventListener('pointercancel', cancel, options);
			window.addEventListener('keydown', escape, { ...options, capture: true });
		}

		node.addEventListener('pointerdown', press);
		return () => node.removeEventListener('pointerdown', press);
	};
}

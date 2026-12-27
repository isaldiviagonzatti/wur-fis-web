/** Lets a wheel or trackpad scroll a horizontal strip without moving the page. */
export function horizontalWheel(node) {
	function wheel(event) {
		if (event.ctrlKey || node.scrollWidth <= node.clientWidth) return;
		const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? node.clientWidth : 1;
		const delta = Math.abs(event.deltaX) >= Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
		if (!delta) return;
		event.preventDefault();
		node.scrollLeft += delta * unit;
	}

	node.addEventListener('wheel', wheel, { passive: false });
	return () => node.removeEventListener('wheel', wheel);
}

/**
 * Ways to take a plan away: the plan file (to reopen later or share), a CSV
 * table of what is in it, and a PNG of the planner's board.
 */
import interLatinUrl from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url';
import { planSections } from './guide-steps.js';

const PNG_WIDTH = 1400;

function filename(title, extension) {
	const slug = (title || 'foodshed-plan')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
	return `${slug || 'foodshed-plan'}.${extension}`;
}

function downloadUrl(url, name) {
	const link = document.createElement('a');
	link.href = url;
	link.download = name;
	document.body.append(link);
	link.click();
	link.remove();
}

function downloadBlob(blob, name) {
	const url = URL.createObjectURL(blob);
	downloadUrl(url, name);
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadPlanFile(plan) {
	const saved = { ...plan, saved: new Date().toISOString() };
	const blob = new Blob([JSON.stringify(saved, null, 2)], { type: 'application/json' });
	downloadBlob(blob, filename(plan.title, 'json'));
}

export async function readPlanFile(file) {
	try {
		return JSON.parse(await file.text());
	} catch {
		throw new Error('This file is not a foodshed plan.');
	}
}

const CSV_HEADER = ['Section', 'Item', 'Description', 'Chosen examples', 'Measures', 'Your note'];

function csvCell(value) {
	const text = String(value ?? '');
	return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function csvRows(content, plan) {
	const selectedRows = planSections(content, plan).flatMap((section) =>
		section.kind
			? section.cards.map(({ card, items, targets, note }) => [
					section.label,
					card.label,
					card.description,
					items.join('; '),
					targets.map((id) => content.elementLabels[id]).join('; '),
					note
				])
			: section.elements.map((element) => [
					section.label,
					element.label,
					element.short,
					'',
					'',
					''
				])
	);
	const collaborationRows = (plan.collaborations ?? []).map(({ from, to, action }) => [
		'Collaborations',
		`${content.actorsById.get(from)?.label ?? from} and ${content.actorsById.get(to)?.label ?? to}`,
		action,
		'',
		'',
		''
	]);
	return [...selectedRows, ...collaborationRows];
}

export function downloadPlanCsv(content, plan) {
	const lines = [CSV_HEADER, ...csvRows(content, plan)].map((row) => row.map(csvCell).join(','));
	// The byte-order mark makes Excel read the file as UTF-8.
	const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
	downloadBlob(blob, filename(plan.title, 'csv'));
}

let fontCss = null;

function asDataUrl(blob) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(reader.result);
		reader.onerror = reject;
		reader.readAsDataURL(blob);
	});
}

/**
 * The site's Inter font as CSS with its Latin file inlined, so the image keeps
 * the site's font. Empty if it cannot be fetched, so the export still works,
 * in a fallback font.
 */
async function interFontCss() {
	if (fontCss !== null) return fontCss;
	try {
		const data = await asDataUrl(await (await fetch(interLatinUrl)).blob());
		fontCss = `@font-face { font-family: 'Inter Variable'; font-style: normal; font-weight: 100 900; src: url(${data}) format('woff2'); }`;
	} catch {
		fontCss = '';
	}
	return fontCss;
}

/**
 * A PNG of the board at twice its size. While it is drawn the board has a fixed
 * width and the `data-exporting` layout (planner.css), which leaves out what is
 * marked data-export="no", so a phone and a projector give the same image.
 */
export async function downloadPlanPng(node, title) {
	const { toPng } = await import('html-to-image');
	const fontEmbedCSS = await interFontCss();
	const before = node.style.width;
	node.style.width = `${PNG_WIDTH}px`;
	node.dataset.exporting = '';
	try {
		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		const dataUrl = await toPng(node, {
			pixelRatio: 2,
			backgroundColor: getComputedStyle(node).getPropertyValue('--world-bg'),
			width: PNG_WIDTH,
			height: node.offsetHeight,
			filter: (child) => child.dataset?.export !== 'no',
			...(fontEmbedCSS ? { fontEmbedCSS } : { skipFonts: true })
		});
		downloadUrl(dataUrl, filename(title, 'png'));
	} finally {
		node.style.width = before;
		delete node.dataset.exporting;
	}
}

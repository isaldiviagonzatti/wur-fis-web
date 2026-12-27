/** Build the planner table, with citations for selected examples and linked evidence. */
import { planSections } from './guide-steps.js';

export const CSV_HEADER = [
	'Section',
	'Item',
	'Description',
	'Chosen examples',
	'Measures',
	'Your note',
	'Linked to',
	'Sources',
	'Measured by'
];

function unique(values) {
	return [...new Set(values)];
}

function cardFor(content, ref) {
	return content.cardsById?.get(ref) ?? content.cards?.find((card) => card.id === ref);
}

function studyUnit(card) {
	if (card.kind === 'data') return 'data category';
	return card.kind;
}

function paperFor(catalogue, content, code) {
	return catalogue.papers?.[code] ?? content.papersById?.get?.(code) ?? content.papers?.[code];
}

function itemPaperCodes(catalogue, card, name) {
	const item = card.items?.find((entry) => entry.name === name);
	if (!item) return [];
	const membership = new Set(card.papers ?? []);
	if (Array.isArray(item.papers)) return unique(item.papers.filter((code) => membership.has(code)));
	const exact = catalogue.items?.[card.id]?.[name];
	if (!Array.isArray(exact)) return [];
	const codes = unique(exact.filter((code) => membership.has(code)));
	return Number.isInteger(item.n) && codes.length !== item.n ? [] : codes;
}

function cardSourceState(catalogue, card, chosen, itemNames = chosen?.items ?? []) {
	if (itemNames.length) {
		const exact = [];
		let complete = true;
		for (const name of itemNames) {
			const codes = itemPaperCodes(catalogue, card, name);
			if (codes.length) exact.push(...codes);
			else complete = false;
		}
		if (exact.length) return { codes: unique(exact), exact: complete, names: itemNames };
	}
	return { codes: card.papers ?? [], exact: false, names: [] };
}

function citationText(catalogue, content, codes) {
	return unique(codes)
		.map((code) => {
			const paper = paperFor(catalogue, content, code);
			if (!paper) return null;
			const authorYear = paper.authors
				? `${paper.authors}${paper.year ? ` (${paper.year})` : ''}`
				: paper.year;
			const title = paper.title ? `“${paper.title}”` : '';
			const url = paper.doi ? `https://doi.org/${paper.doi}` : paper.url;
			return [authorYear, title, url].filter(Boolean).join('. ');
		})
		.filter(Boolean);
}

function selectedSourceLines(catalogue, content, card, chosen, includeCategoryStudies = true) {
	const itemNames = chosen.items ?? [];
	if (catalogue.unavailable) return ['The source catalogue could not be loaded for this export.'];
	const lines = [];
	if (!itemNames.length) {
		if (!includeCategoryStudies) return lines;
		const citations = citationText(catalogue, content, card.papers ?? []);
		if (citations.length) lines.push(`Studies using this ${studyUnit(card)}: ${citations.join(' | ')}`);
		return lines;
	}

	const missing = [];
	for (const name of itemNames) {
		const codes = itemPaperCodes(catalogue, card, name);
		const citations = citationText(catalogue, content, codes);
		if (citations.length) lines.push(`Selected example “${name}”: ${citations.join(' | ')}`);
		else missing.push(name);

		const item = card.items?.find((entry) => entry.name === name);
		if (item?.url) lines.push(`Selected example “${name}” source URL: ${item.url}`);
	}

	if (missing.length) {
		const citations = citationText(catalogue, content, card.papers ?? []);
		if (citations.length) {
			lines.push(
				`Studies using this ${studyUnit(card)} (item-specific citations unavailable for “${missing.join('; ')}”): ${citations.join(' | ')}`
			);
		}
	}
	return lines;
}

function methodInputSourceLines(catalogue, content, chosen, onlyDataRef = null) {
	const lines = [];
	const method = cardFor(content, chosen.ref);
	if (method?.kind !== 'method') return lines;
	for (const [ref, names] of Object.entries(chosen.inputItems ?? {})) {
		const dataCard = cardFor(content, ref);
		if (
			dataCard?.kind !== 'data' ||
			(onlyDataRef && onlyDataRef !== ref) ||
			!chosen.links?.includes(ref) ||
			!names.length
		) continue;
		for (const name of names) {
			const codes = itemPaperCodes(catalogue, dataCard, name);
			const citations = citationText(catalogue, content, codes);
			const item = dataCard.items?.find((entry) => entry.name === name);
			const context = `Data example “${name}” from ${dataCard.label} selected for ${method.label}`;
			if (citations.length) {
				lines.push(`${context}: ${citations.join(' | ')}`);
			} else if (dataCard.papers?.length) {
				const cardCitations = citationText(catalogue, content, dataCard.papers);
				if (cardCitations.length) {
					lines.push(
						`${context}. Studies using this data category (item-specific citations unavailable): ${cardCitations.join(' | ')}`
					);
				}
			}
			if (item?.url) {
				lines.push(`${context} source URL: ${item.url}`);
			}
		}
	}
	return lines;
}

function methodInputExamples(content, chosenByRef, dataRef) {
	const assignments = [];
	for (const chosen of chosenByRef.values()) {
		const method = cardFor(content, chosen.ref);
		const names = chosen.inputItems?.[dataRef] ?? [];
		if (method?.kind === 'method' && chosen.links?.includes(dataRef) && names.length) {
			assignments.push(`${method.label}: ${names.join('; ')}`);
		}
	}
	return assignments;
}

function relationSourceLines(catalogue, content, chosenByRef, sourceRef, targetRef) {
	const sourceCard = cardFor(content, sourceRef);
	const targetCard = cardFor(content, targetRef);
	const sourceChosen = chosenByRef.get(sourceRef);
	const targetChosen = chosenByRef.get(targetRef);
	if (!sourceCard || !targetCard || !sourceChosen || !targetChosen) return [];

	let targetNames = targetChosen.items ?? [];
	const methodInputs = sourceChosen.inputItems?.[targetRef];
	if (sourceCard.kind === 'method' && methodInputs?.length) targetNames = methodInputs;

	const sourceState = cardSourceState(catalogue, sourceCard, sourceChosen);
	const targetState = cardSourceState(catalogue, targetCard, targetChosen, targetNames);
	const targetCodes = new Set(targetState.codes);
	const shared = sourceState.codes.filter((code) => targetCodes.has(code));
	const citations = citationText(catalogue, content, shared);
	if (!citations.length) return [];

	const scope = sourceState.exact && targetState.exact
		? ` for selected examples ${sourceState.names.join('; ')} and ${targetState.names.join('; ')}`
		: '';
	const line = `Studies linked to both ${sourceCard.label} and ${targetCard.label}${scope}: ${citations.join(' | ')}`;
	return [line];
}

function linkedLabels(content, links = [], inputItems = {}) {
	return links
		.map((ref) => {
			const label = cardFor(content, ref)?.label;
			const names = inputItems?.[ref] ?? [];
			return label && names.length ? `${label} (${names.join('; ')})` : label;
		})
		.filter(Boolean)
		.join('; ');
}

/** Plan rows and source strings from the loaded plan plus lazy citation catalogue. */
export function planCsvRows(content, plan, catalogue) {
	const chosenByRef = new Map((plan.cards ?? []).map((chosen) => [chosen.ref, chosen]));
	const relationLinesByRef = new Map();
	for (const chosen of chosenByRef.values()) {
		for (const targetRef of chosen.links ?? []) {
			const line = relationSourceLines(catalogue, content, chosenByRef, chosen.ref, targetRef)[0];
			if (!line) continue;
			for (const ref of [chosen.ref, targetRef]) {
				const lines = relationLinesByRef.get(ref) ?? [];
				lines.push(line);
				relationLinesByRef.set(ref, lines);
			}
		}
	}

	const selectedRows = planSections(content, plan).flatMap((section) =>
		section.kind
			? section.cards.map(({ card, ref, items, targets, note, links = [], inputItems }) => {
					const chosen = chosenByRef.get(ref) ?? { ref, items, links, inputItems };
					const methodExamples = card.kind === 'data' ? methodInputExamples(content, chosenByRef, ref) : [];
					const inputSources = card.kind === 'method'
						? methodInputSourceLines(catalogue, content, chosen)
						: card.kind === 'data'
							? [...chosenByRef.values()].flatMap((method) =>
									methodInputSourceLines(catalogue, content, method, ref)
								)
							: [];
					const directExamples = items ?? [];
					const examples = [...directExamples, ...methodExamples];
					const sources = [
						...selectedSourceLines(
							catalogue,
							content,
							card,
							chosen,
							card.kind !== 'data' || directExamples.length > 0 || methodExamples.length === 0
						),
						...inputSources,
						...(relationLinesByRef.get(ref) ?? [])
					];
					return [
						section.label,
						card.label,
						card.description,
						examples.join('; '),
						targets.map((id) => content.elementLabels[id]).join('; '),
						note,
						linkedLabels(content, links, inputItems),
						unique(sources).join(' | '),
						''
					];
				})
			: section.elements.map((element) => {
					const measuredBy = (plan.cards ?? [])
						.filter((chosen) => {
							const card = cardFor(content, chosen.ref);
							return card?.kind === 'indicator' && chosen.targets?.includes(element.id);
						})
						.map((chosen) => cardFor(content, chosen.ref).label);
					return [section.label, element.label, element.short, '', '', '', '', '', unique(measuredBy).join('; ')];
				})
	);
	if (plan.note?.trim()) selectedRows.push(['Your plan', 'Note', '', '', '', plan.note, '', '', '']);
	const collaborationRows = (plan.collaborations ?? []).map(({ from, to, action }) => [
		'Collaborations',
		`${content.actorsById.get(from)?.label ?? from} and ${content.actorsById.get(to)?.label ?? to}`,
		action,
		'',
		'',
		'',
		'',
		'',
		''
	]);
	return [...selectedRows, ...collaborationRows];
}

export function planCsvText(content, plan, catalogue) {
	const csvCell = (value) => {
		const text = String(value ?? '');
		return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
	};
	return [CSV_HEADER, ...planCsvRows(content, plan, catalogue)]
		.map((row) => row.map(csvCell).join(','))
		.join('\r\n');
}

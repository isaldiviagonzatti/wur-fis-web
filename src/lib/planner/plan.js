/**
 * The plan: one plain object holding everything the user chose, which is also
 * what a plan file and the browser storage hold.
 *
 * { format: 'fis-foodshed-plan', version: 3, title, note,
 *   profile: { actor, objective, topics: [] },
 *   elements: [elementId],
 *   cards: [{ ref, items: [itemName], note, targets: [elementId], links: [ref],
 *     inputItems: { [dataRef]: [itemName] } }],
 *   collaborations: [{ from: actorId, to: actorId, action }] }
 *
 * A card's `targets` are the elements of the plan it measures (indicators).
 * A card's optional `links` are other chosen cards in its evidence chain.
 *
 * Updates return new objects. `normalisePlan` checks a saved plan against the
 * current content and also reads files of the earlier, board-based planner
 * (version 2).
 */

export const PLAN_FORMAT = 'fis-foodshed-plan';
const PLAN_VERSION = 3;
const STORAGE_KEY = 'fis-foodshed-planner:v3';
const NOT_A_PLAN = 'This file is not a foodshed plan.';

export function emptyPlan() {
	return {
		format: PLAN_FORMAT,
		version: PLAN_VERSION,
		title: '',
		note: '',
		profile: { actor: null, objective: '', topics: [] },
		elements: [],
		cards: [],
		collaborations: []
	};
}

const toggled = (list, value) =>
	list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];

/** Adds or removes an element; a removed one is no longer measured by any card. */
export function toggleElement(plan, id) {
	const elements = toggled(plan.elements, id);
	if (elements.includes(id)) return { ...plan, elements };
	const cards = plan.cards.map((card) => ({
		...card,
		targets: card.targets.filter((target) => target !== id)
	}));
	return { ...plan, elements, cards };
}

export function toggleTopic(plan, id) {
	return { ...plan, profile: { ...plan.profile, topics: toggled(plan.profile.topics, id) } };
}

/** Choosing who is planning adds the actor's activities; none are ever removed for you. */
export function chooseActor(plan, content, id) {
	const actor = content.actorsById.get(id);
	const added = (actor?.activities ?? []).filter(
		(element) => content.elementsById.has(element) && !plan.elements.includes(element)
	);
	return {
		...plan,
		profile: { ...plan.profile, actor: actor ? id : null },
		elements: [...plan.elements, ...added]
	};
}

const sameCollaboration = (left, right) =>
	left.from === right.from && left.to === right.to && left.action === right.action;

export function addCollaboration(plan, collaboration) {
	const collaborations = plan.collaborations ?? [];
	if (collaborations.some((entry) => sameCollaboration(entry, collaboration))) return plan;
	return { ...plan, collaborations: [...collaborations, { ...collaboration }] };
}

export function editCollaboration(plan, index, collaboration) {
	const current = plan.collaborations?.[index];
	if (!current) return plan;
	if (sameCollaboration(current, collaboration)) return plan;

	const collaborations = plan.collaborations.filter((_, entryIndex) => entryIndex !== index);
	if (collaborations.some((entry) => sameCollaboration(entry, collaboration))) {
		return { ...plan, collaborations };
	}
	collaborations.splice(index, 0, { ...collaboration });
	return { ...plan, collaborations };
}

export function removeCollaboration(plan, index) {
	if (!Number.isInteger(index) || index < 0 || index >= (plan.collaborations?.length ?? 0)) {
		return plan;
	}
	return { ...plan, collaborations: plan.collaborations.filter((_, entryIndex) => entryIndex !== index) };
}

export function findCard(plan, ref) {
	return plan.cards.find((card) => card.ref === ref);
}

const newCard = (ref) => ({ ref, items: [], note: '', targets: [], links: [] });

function updateCard(plan, ref, update) {
	const cards = findCard(plan, ref) ? plan.cards : [...plan.cards, newCard(ref)];
	return { ...plan, cards: cards.map((card) => (card.ref === ref ? update(card) : card)) };
}

export function addCard(plan, ref) {
	return updateCard(plan, ref, (card) => card);
}

function withoutEvidenceTarget(card, targetRef) {
	const next = { ...card, links: (card.links ?? []).filter((ref) => ref !== targetRef) };
	if (card.inputItems && Object.hasOwn(card.inputItems, targetRef)) {
		const { [targetRef]: removed, ...remaining } = card.inputItems;
		if (Object.keys(remaining).length) next.inputItems = remaining;
		else delete next.inputItems;
	}
	return next;
}

export function removeCard(plan, ref) {
	return {
		...plan,
		cards: plan.cards.filter((card) => card.ref !== ref).map((card) => withoutEvidenceTarget(card, ref))
	};
}

const canLinkEvidence = (source, target) =>
	(source?.kind === 'indicator' && target?.kind === 'method') ||
	(source?.kind === 'method' && target?.kind === 'data');

/** Links a chosen indicator to a method, or a chosen method to a data card. */
export function linkEvidence(plan, content, sourceRef, targetRef) {
	const source = content.cardsById.get(sourceRef);
	const target = content.cardsById.get(targetRef);
	const chosen = findCard(plan, sourceRef);
	if (!chosen || !canLinkEvidence(source, target)) {
		return plan;
	}
	if (chosen.links?.includes(targetRef) && findCard(plan, targetRef)) return plan;
	const next = findCard(plan, targetRef) ? plan : addCard(plan, targetRef);
	return updateCard(next, sourceRef, (card) =>
		card.links?.includes(targetRef)
			? card
			: { ...card, links: [...(card.links ?? []), targetRef] }
	);
}

/** Removes one directed indicator to method or method to data link. */
export function unlinkEvidence(plan, sourceRef, targetRef) {
	if (!findCard(plan, sourceRef)) return plan;
	return updateCard(plan, sourceRef, (card) => withoutEvidenceTarget(card, targetRef));
}

/** Toggles one named data input on an existing method to data link. */
export function toggleMethodInputItem(plan, content, methodRef, dataRef, name) {
	const method = content.cardsById.get(methodRef);
	const data = content.cardsById.get(dataRef);
	const chosen = findCard(plan, methodRef);
	if (
		method?.kind !== 'method' ||
		data?.kind !== 'data' ||
		!chosen?.links?.includes(dataRef) ||
		!findCard(plan, dataRef) ||
		!data.items?.some((item) => item.name === name)
	) {
		return plan;
	}

	return updateCard(plan, methodRef, (card) => {
		const inputItems = new Map(Object.entries(asRecord(card.inputItems)));
		const selected = asList(inputItems.get(dataRef));
		const next = selected.includes(name)
			? selected.filter((item) => item !== name)
			: [...selected, name];
		if (next.length) inputItems.set(dataRef, next);
		else inputItems.delete(dataRef);

		const updated = { ...card };
		if (inputItems.size) updated.inputItems = Object.fromEntries(inputItems);
		else delete updated.inputItems;
		return updated;
	});
}

/** Records that a card measures an element, adding either to the plan when needed. */
export function linkCard(plan, ref, elementId) {
	const elements = plan.elements.includes(elementId)
		? plan.elements
		: [...plan.elements, elementId];
	return updateCard({ ...plan, elements }, ref, (card) =>
		card.targets.includes(elementId) ? card : { ...card, targets: [...card.targets, elementId] }
	);
}

export function unlinkCard(plan, ref, elementId) {
	if (!findCard(plan, ref)) return plan;
	return updateCard(plan, ref, (card) => ({
		...card,
		targets: card.targets.filter((target) => target !== elementId)
	}));
}

/** Ticks or unticks one of a card's examples, adding the card when needed. */
export function toggleCardItem(plan, ref, name) {
	return updateCard(plan, ref, (card) => ({ ...card, items: toggled(card.items, name) }));
}

export function setCardNote(plan, ref, note) {
	return updateCard(plan, ref, (card) => ({ ...card, note }));
}

/** What suggestions are scored against: the elements, the actor and the topics. */
export function planTargets(content, plan) {
	const targets = plan.elements.map((id) => content.elementsById.get(id)).filter(Boolean);
	const actor = content.actorsById.get(plan.profile.actor);
	if (actor?.papers.length) targets.push(actor);
	for (const id of plan.profile.topics) {
		const topic = content.topicsById.get(id);
		if (topic) targets.push(topic);
	}
	return targets;
}

export function hasChoices(plan) {
	return Boolean(
		plan.elements.length ||
		plan.cards.length ||
		plan.note?.trim() ||
		plan.profile.topics.length ||
		plan.profile.actor ||
		plan.collaborations?.length
	);
}

const asList = (value) => (Array.isArray(value) ? value : []);
const asText = (value) => (typeof value === 'string' ? value : '');
const asRecord = (value) =>
	value && typeof value === 'object' && !Array.isArray(value) ? value : {};

/** The parts of a saved plan of either version, in the shape of version 3, still unchecked. */
function savedParts(saved) {
	if (saved.version === PLAN_VERSION) {
		return {
			elements: asList(saved.elements),
			cards: asList(saved.cards),
			collaborations: asList(saved.collaborations),
			lost: 0
		};
	}
	// Version 2 kept the answers, the elements in scope and the board's cards and notes.
	const board = asList(saved.cards);
	return {
		elements: [
			...asList(saved.profile?.outcomes),
			...asList(saved.profile?.capacities),
			...asList(saved.scope)
		],
		cards: board.filter((card) => card?.type === 'card'),
		collaborations: [],
		lost: board.filter((card) => card?.type === 'note' && asText(card.note).trim()).length
	};
}

/**
 * A saved plan reduced to what the content still has. `dropped` counts what was
 * left out: unknown elements, topics, cards, examples, collaborations, and the
 * free notes of a version 2 board.
 */
export function normalisePlan(saved, content) {
	if (saved?.format !== PLAN_FORMAT || ![2, PLAN_VERSION].includes(saved.version)) {
		throw new Error(NOT_A_PLAN);
	}
	const parts = savedParts(saved);
	let dropped = parts.lost;

	const known = (ids, lookup) =>
		[...new Set(ids)].filter((id) => {
			if (lookup.has(id)) return true;
			dropped++;
			return false;
		});

	const elements = known(parts.elements, content.elementsById);
	const inPlan = new Set(elements);
	const cards = new Map();
	const pendingInputItems = new Map();
	for (const entry of parts.cards) {
		const card = content.cardsById.get(entry?.ref);
		if (!card) {
			dropped++;
			continue;
		}
		const names = new Set(card.items.map((item) => item.name));
		const before = cards.get(entry.ref) ?? newCard(entry.ref);
		const chosen = {
			ref: entry.ref,
			items: known([...before.items, ...asList(entry.items)], names),
			note: [before.note, asText(entry.note)].filter(Boolean).join('\n'),
			targets: [...new Set([...before.targets, ...asList(entry.targets)])].filter((id) =>
				inPlan.has(id)
			),
			links: [...new Set([...(before.links ?? []), ...asList(entry.links)])]
		};
		const inputItems = pendingInputItems.get(entry.ref) ?? new Map();
		for (const [dataRef, selected] of Object.entries(asRecord(entry.inputItems))) {
			inputItems.set(dataRef, new Set([...(inputItems.get(dataRef) ?? []), ...asList(selected)]));
		}
		pendingInputItems.set(entry.ref, inputItems);
		cards.set(entry.ref, chosen);
	}

	for (const chosen of cards.values()) {
		const source = content.cardsById.get(chosen.ref);
		chosen.links = chosen.links.filter((targetRef) => {
			const target = content.cardsById.get(targetRef);
			if (cards.has(targetRef) && canLinkEvidence(source, target)) return true;
			dropped++;
			return false;
		});
		const inputItems = [];
		if (source?.kind === 'method') {
			for (const [dataRef, selected] of pendingInputItems.get(chosen.ref) ?? []) {
				const data = content.cardsById.get(dataRef);
				if (data?.kind !== 'data' || !chosen.links.includes(dataRef) || !cards.has(dataRef)) continue;
				const available = new Set((data.items ?? []).map((item) => item.name));
				const names = known([...selected], available);
				if (names.length) inputItems.push([dataRef, names]);
			}
		}
		if (inputItems.length) chosen.inputItems = Object.fromEntries(inputItems);
		else delete chosen.inputItems;
	}

	const collaborations = [];
	for (const entry of parts.collaborations) {
		const collaboration = {
			from: entry?.from,
			to: entry?.to,
			action: asText(entry?.action)
		};
		if (
			typeof collaboration.from !== 'string' ||
			typeof collaboration.to !== 'string' ||
			!content.actorsById.has(collaboration.from) ||
			!content.actorsById.has(collaboration.to) ||
			collaboration.from === collaboration.to ||
			!collaboration.action.trim()
		) {
			dropped++;
			continue;
		}
		if (!collaborations.some((saved) => sameCollaboration(saved, collaboration))) {
			collaborations.push(collaboration);
		}
	}

	const plan = {
		...emptyPlan(),
		title: asText(saved.title),
		note: asText(saved.note),
		profile: {
			actor: content.actorsById.has(saved.profile?.actor) ? saved.profile.actor : null,
			objective: asText(saved.profile?.objective),
			topics: known(asList(saved.profile?.topics), content.topicsById)
		},
		elements,
		cards: [...cards.values()],
		collaborations
	};
	return { plan, dropped };
}

// Storage can be unavailable (private windows, blocked site data); the planner
// then still works, it just does not survive a reload.
export function loadStoredPlan() {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		return raw ? JSON.parse(raw) : null;
	} catch {
		return null;
	}
}

export function storePlan(plan) {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(plan));
	} catch {
		// Reported by canStorePlans; nothing more to do per save.
	}
}

export function canStorePlans() {
	try {
		localStorage.setItem(`${STORAGE_KEY}:test`, '1');
		localStorage.removeItem(`${STORAGE_KEY}:test`);
		return true;
	} catch {
		return false;
	}
}

/**
 * What goes together: which methods, indicators, data and food-system elements
 * suit the choices already in a plan.
 *
 * Everything that carries papers (an element, a card, an actor, a topic) is a
 * set of opaque paper codes. Two sets go together when a code in one is more
 * often in the other than chance would have it, measured by the phi
 * coefficient of the two memberships over all codes. Unlike a plain count it
 * does not favour what nearly every paper does, and unlike a share it does not
 * favour what a single paper does, helped by requiring at least MIN_SHARED
 * codes in common.
 *
 * A target is { id, label, paperSet }: what the plan is about. A candidate is
 * scored against several targets by summing its phi with each, and `why` keeps
 * the targets it goes with, to explain the suggestion.
 */

export const MIN_SHARED = 3;
// Below this a card barely goes with the plan and is not worth suggesting.
export const MIN_SCORE = 0.1;

export function association(a, b, total) {
	let shared = 0;
	for (const code of a) if (b.has(code)) shared++;
	const onlyA = a.size - shared;
	const onlyB = b.size - shared;
	const neither = total - shared - onlyA - onlyB;
	const denominator = Math.sqrt(a.size * b.size * (total - a.size) * (total - b.size));
	const phi = denominator ? (shared * neither - onlyA * onlyB) / denominator : 0;
	return { shared, phi };
}

/** Candidates that go with the targets, best first; each with its score and reasons. */
export function rankAgainst(candidates, targets, total) {
	const ranked = [];
	for (const entry of candidates) {
		let score = 0;
		const why = [];
		for (const target of targets) {
			if (target.id === entry.id) continue;
			const fit = association(entry.paperSet, target.paperSet, total);
			score += fit.phi;
			if (fit.phi > 0 && fit.shared >= MIN_SHARED) why.push({ target, shared: fit.shared });
		}
		if (why.length && score > 0) ranked.push({ entry, score, why });
	}
	return ranked.sort((a, b) => b.score - a.score);
}

// The catch-all cards ("Other methods") tell nothing as a suggestion.
export const CATCH_ALL = /:other$/;

/** The cards of one kind that go with the targets well enough to suggest. */
function suggestedCards(content, kind, targets, n) {
	const candidates = content.cards.filter(
		(card) => card.kind === kind && !CATCH_ALL.test(card.id)
	);
	return rankAgainst(candidates, targets, content.paperCount)
		.filter((item) => item.score >= MIN_SCORE)
		.slice(0, n);
}

/**
 * The best cards of each kind for the targets. Methods and data are also scored
 * against `extra` targets, such as the indicator cards already in the plan.
 */
export function recommendCards(content, targets, extra = [], perKind = 6) {
	const both = [...targets, ...extra];
	return Object.fromEntries(
		content.cardKinds.map(({ value }) => [
			value,
			suggestedCards(content, value, value === 'indicator' ? targets : both, perKind)
		])
	);
}

/** The indicator cards that go with one element. */
export function indicatorsFor(content, element, n = 4) {
	return suggestedCards(content, 'indicator', [element], n);
}

/** Up to `n` cards of each of `kinds` that go with one card. */
export function companionsFor(content, card, kinds, n = 3) {
	return kinds.flatMap((kind) => suggestedCards(content, kind, [card], n));
}

/**
 * Elements not yet in the plan that go with what is in it. Only drivers,
 * activities and structural properties are suggested; outcomes and resilience
 * capacities are the planner's own choice.
 */
export function suggestElements(content, targets, scope, n = 3) {
	const candidates = content.suggestable.filter((element) => !scope.includes(element.id));
	return rankAgainst(candidates, targets, content.paperCount).slice(0, n);
}

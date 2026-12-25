/**
 * The guided path of the planner: its six steps, each with its colour and what
 * it brings forward in the picture, and the sections of a plan.
 */

export const STEPS = [
	{
		id: 'system',
		hue: 'var(--world-green)',
		label: 'Food system',
		question: 'Which parts of the food system does your plan cover?',
		mark: 'food system',
		hint: 'Pick them in the picture',
		spotlight: ['activities']
	},
	{
		id: 'outcomes',
		hue: 'var(--world-teal)',
		label: 'Outcomes',
		question: 'What should your plan improve?',
		mark: 'improve',
		hint: 'Pick outcomes on the right of the picture',
		spotlight: ['outcomes']
	},
	{
		id: 'risks',
		hue: 'var(--world-terra)',
		label: 'Change and risk',
		question: 'What could change or go wrong?',
		mark: 'change or go wrong',
		hint: 'Pick changes on the left, shocks above, and ways to cope on the ring',
		spotlight: ['drivers', 'shocks', 'resilience']
	},
	{
		id: 'indicators',
		hue: 'var(--world-gold)',
		label: 'Indicators',
		question: 'What will you measure?',
		mark: 'measure',
		hint: 'Pick indicators below, or drag one onto the part it measures',
		spotlight: null
	},
	{
		id: 'tools',
		hue: 'var(--world-plum)',
		label: 'Methods and data',
		question: 'How will you analyse it?',
		mark: 'analyse',
		hint: 'Pick methods and data below',
		spotlight: null
	},
	{
		id: 'plan',
		hue: 'var(--world-ink)',
		label: 'Your plan',
		question: 'Your plan',
		hint: 'Download it, or keep changing it',
		spotlight: null
	}
];

export const stepIndex = (id) => STEPS.findIndex((step) => step.id === id);

const SECTIONS = [
	{ id: 'system', label: 'Food system', step: 'system', zones: ['activities'] },
	{ id: 'outcomes', label: 'Outcomes', step: 'outcomes', zones: ['outcomes'] },
	{ id: 'risks', label: 'Change and risk', step: 'risks', zones: ['drivers', 'resilience'] },
	{ id: 'indicator', label: 'Indicators', step: 'indicators', kind: 'indicator' },
	{ id: 'method', label: 'Methods', step: 'tools', kind: 'method' },
	{ id: 'data', label: 'Data', step: 'tools', kind: 'data' }
];

/** The plan by section: the chosen elements, or the chosen cards with their content. */
export function planSections(content, plan) {
	return SECTIONS.map((section) => {
		if (section.kind) {
			const cards = plan.cards
				.map((chosen) => ({ ...chosen, card: content.cardsById.get(chosen.ref) }))
				.filter(({ card }) => card?.kind === section.kind);
			return { ...section, cards, count: cards.length };
		}
		const elements = content.elements.filter(
			(element) => section.zones.includes(element.zone) && plan.elements.includes(element.id)
		);
		return { ...section, elements, count: elements.length };
	});
}

/** How many choices each step holds, for the guide. */
export function stepCounts(content, plan) {
	const counts = Object.fromEntries(STEPS.map((step) => [step.id, 0]));
	for (const section of planSections(content, plan)) counts[section.step] += section.count;
	return counts;
}

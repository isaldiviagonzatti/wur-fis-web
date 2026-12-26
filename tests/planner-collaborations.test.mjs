/** Verify collaboration updates and saved plan compatibility. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	PLAN_FORMAT,
	addCollaboration,
	editCollaboration,
	emptyPlan,
	hasChoices,
	normalisePlan,
	removeCollaboration
} from '../src/lib/planner/plan.js';

const content = {
	actorsById: new Map([
		['growers', { id: 'growers' }],
		['traders', { id: 'traders' }],
		['city', { id: 'city' }]
	]),
	elementsById: new Map(),
	cardsById: new Map(),
	topicsById: new Map()
};

test('collaborations are immutable, deduplicated and count as a plan choice', () => {
	const plan = emptyPlan();
	const collaboration = { from: 'growers', to: 'traders', action: 'Share forecasts' };
	const withCollaboration = addCollaboration(plan, collaboration);

	assert.deepEqual(plan.collaborations, []);
	assert.deepEqual(withCollaboration.collaborations, [collaboration]);
	assert.equal(addCollaboration(withCollaboration, collaboration), withCollaboration);
	assert.equal(hasChoices(plan), false);
	assert.equal(hasChoices(withCollaboration), true);
});

test('collaborations can be edited, deduplicated on edit and removed', () => {
	const first = { from: 'growers', to: 'traders', action: 'Share forecasts' };
	const second = { from: 'city', to: 'growers', action: 'Coordinate storage' };
	const plan = addCollaboration(addCollaboration(emptyPlan(), first), second);
	const changed = { from: 'city', to: 'traders', action: 'Share market updates' };

	assert.deepEqual(editCollaboration(plan, 1, changed).collaborations, [first, changed]);
	assert.deepEqual(editCollaboration(plan, 1, first).collaborations, [first]);
	assert.deepEqual(removeCollaboration(plan, 0).collaborations, [second]);
	assert.equal(removeCollaboration(plan, 9), plan);
});

test('version 3 plans normalize collaborations and older plans load with none', () => {
	const collaboration = { from: 'growers', to: 'traders', action: 'Share forecasts' };
	const saved = {
		format: PLAN_FORMAT,
		version: 3,
		profile: {},
		elements: [],
		cards: [],
		collaborations: [
			collaboration,
			collaboration,
			{ from: 'missing', to: 'traders', action: 'Share forecasts' },
			{ from: 'city', to: 'city', action: 'Meet' },
			{ from: 'city', to: 'traders', action: '  ' }
		]
	};
	const normalized = normalisePlan(saved, content);
	const old = normalisePlan(
		{ format: PLAN_FORMAT, version: 2, profile: {}, scope: [], cards: [] },
		content
	);

	assert.deepEqual(normalized.plan.collaborations, [collaboration]);
	assert.equal(normalized.dropped, 3);
	assert.deepEqual(old.plan.collaborations, []);
});

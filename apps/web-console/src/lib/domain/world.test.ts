import { describe, expect, test } from 'bun:test';
import {
	actorByRole,
	advanceParcelStage,
	castQuorumVote,
	computeCityMetrics,
	createInitialCity,
	probeAdversarialAction,
	proposeParcel,
	resolveHoldProject,
	toPublicViews,
	verifyAuditChain
} from './world';

describe('CIVITAS City domain simulation invariants', () => {
	test('initial city boots with valid SHA-256 chain and exact zero trial balance', () => {
		const world = createInitialCity();
		const metrics = computeCityMetrics(world);
		expect(metrics.chainValid).toBe(true);
		expect(metrics.trialNet).toBe(0);
		expect(metrics.onHold).toBe(1);
	});

	test('proposer cannot self-approve and AI cannot auto-settle Class-3 payment', () => {
		let world = createInitialCity();
		world = proposeParcel(world, 0, 0, 'lighting');
		const created = world.projects[world.projects.length - 1];

		world = probeAdversarialAction(world, created.id, 'self_approve');
		expect(world.auditEvents[world.auditEvents.length - 1].reasonCode).toBe(
			'SOD_PROPOSER_CANNOT_REVIEW'
		);

		world = probeAdversarialAction(world, 'PRJ-008', 'ai_autopay');
		expect(world.auditEvents[world.auditEvents.length - 1].reasonCode).toBe(
			'AGENT_CLASS3_HUMAN_APPROVAL_REQUIRED'
		);
		expect(verifyAuditChain(world.auditEvents).valid).toBe(true);
	});

	test('multi-sig quorum gates approval, and 3-way match hold resolution preserves trial balance 0', () => {
		let world = createInitialCity();
		// PRJ-009 starts with 1/2 votes
		world = advanceParcelStage(world, 'PRJ-009');
		expect(world.projects.find((p) => p.id === 'PRJ-009')?.state).toBe('UnderReview');

		world = castQuorumVote(world, 'PRJ-009', actorByRole('IndependentVerifier'));
		world = advanceParcelStage(world, 'PRJ-009');
		expect(world.projects.find((p) => p.id === 'PRJ-009')?.state).toBe('Approved');

		// PRJ-004 is OnHold (48 verified vs 60 billed)
		world = resolveHoldProject(world, 'PRJ-004', 55, 250_000_000);
		expect(world.projects.find((p) => p.id === 'PRJ-004')?.state).toBe('OnHold');

		world = resolveHoldProject(world, 'PRJ-004', 48, 232_000_000);
		expect(world.projects.find((p) => p.id === 'PRJ-004')?.state).toBe('InvoiceMatched');

		world = advanceParcelStage(world, 'PRJ-004');
		expect(world.projects.find((p) => p.id === 'PRJ-004')?.state).toBe('Completed');
		expect(computeCityMetrics(world).trialNet).toBe(0);
	});

	test('public view omits internal stageActors and reviewCase', () => {
		const world = createInitialCity();
		const serialized = JSON.stringify(toPublicViews(world));
		expect(serialized.includes('stageActors')).toBe(false);
		expect(serialized.includes('act-proposer-01')).toBe(false);
	});
});

import { describe, expect, test } from 'bun:test';
import { verifyAuditChain } from './audit';
import { actorByRole } from './catalog';
import { createInitialCity } from './seed';
import { sha256Hex } from './sha256';
import { computeCityMetrics, dispatchCityAction, toPublicViews } from './simulation';

describe('CIVITAS City domain simulation invariants', () => {
	test('sha256Hex matches NIST FIPS 180-4 empty, single-block, and multi-block vectors', () => {
		expect(sha256Hex('')).toBe(
			'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
		);
		expect(sha256Hex('abc')).toBe(
			'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
		);
		expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe(
			'248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'
		);
	});

	test('road adjacency blocks isolated parcel and allows road-adjacent parcel', () => {
		let world = createInitialCity();
		const before = world.projects.length;
		world = dispatchCityAction(world, {
			type: 'PROPOSE_PARCEL',
			gridX: 0,
			gridY: 0,
			blueprint: 'clinic'
		});
		expect(world.projects.length).toBe(before);

		world = dispatchCityAction(world, {
			type: 'PROPOSE_PARCEL',
			gridX: 2,
			gridY: 2,
			blueprint: 'clinic'
		});
		expect(world.projects.length).toBe(before + 1);
	});

	test('SoD prevents self-approval and AI bot cannot execute Class-3 settlement', () => {
		let world = createInitialCity();
		world = dispatchCityAction(world, {
			type: 'PROPOSE_PARCEL',
			gridX: 1,
			gridY: 2,
			blueprint: 'lighting'
		});
		const created = world.projects[world.projects.length - 1];
		world = dispatchCityAction(world, {
			type: 'CAST_VOTE',
			projectId: created.id,
			voter: actorByRole('IndependentVerifier')
		});
		world = dispatchCityAction(world, {
			type: 'CAST_VOTE',
			projectId: created.id,
			voter: actorByRole('ProcurementOfficer')
		});

		world = dispatchCityAction(world, {
			type: 'ADVANCE_PROJECT',
			projectId: created.id,
			overrideActor: {
				id: created.stageActors.proposer!,
				label: 'Spoofed Reviewer',
				role: 'BudgetAuthority',
				isAgent: false
			}
		});
		expect(world.auditEvents[world.auditEvents.length - 1].reasonCode).toBe(
			'SOD_PROPOSER_CANNOT_REVIEW'
		);

		world = dispatchCityAction(world, {
			type: 'RESOLVE_DILEMMA',
			projectId: 'PRJ-004',
			upholdRule: true
		});
		world = dispatchCityAction(world, {
			type: 'ADVANCE_PROJECT',
			projectId: 'PRJ-004',
			overrideActor: actorByRole('AgentBudget')
		});
		expect(world.auditEvents[world.auditEvents.length - 1].reasonCode).toBe(
			'AGENT_CLASS3_HUMAN_APPROVAL_REQUIRED'
		);
	});

	test('tick loop decays trust on unresolved hold, auto-advances via audit, and preserves zero trial balance', () => {
		let world = createInitialCity();
		const initialTrust = world.trust;
		const initialAuditCount = world.auditEvents.length;

		for (let i = 0; i < 6; i++) {
			world = dispatchCityAction(world, { type: 'TICK_ECONOMY' });
		}
		expect(world.trust).toBeLessThan(initialTrust);
		expect(world.auditEvents.length).toBeGreaterThan(initialAuditCount);

		world = dispatchCityAction(world, {
			type: 'RESOLVE_DILEMMA',
			projectId: 'PRJ-004',
			upholdRule: true
		});
		world = dispatchCityAction(world, { type: 'ADVANCE_PROJECT', projectId: 'PRJ-004' });

		const metrics = computeCityMetrics(world);
		expect(metrics.trialNet).toBe(0);
		expect(metrics.chainValid).toBe(true);
		expect(verifyAuditChain(world.auditEvents).valid).toBe(true);
		expect(JSON.stringify(toPublicViews(world)).includes('stageActors')).toBe(false);
	});
});

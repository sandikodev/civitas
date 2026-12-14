import { appendAudit } from './audit';
import type { CityWorld, TerrainKind } from './types';

export function createInitialCity(): CityWorld {
	const size = 8;
	const terrain: TerrainKind[][] = Array.from({ length: size }, (_, y) =>
		Array.from({ length: size }, (_, x): TerrainKind => {
			if (y === 5) return 'canal';
			if (y === 3 || x === 3) return 'road';
			if ((x === 2 && y === 2) || (x === 5 && y === 2)) return 'park';
			return 'grass';
		})
	);

	const t0 = 'T0001';
	let world: CityWorld = {
		tick: 1,
		mapSize: size,
		population: 1240,
		trust: 82,
		terrain,
		budgetPools: [
			{
				code: 'APBD-INFRA-2026',
				name: 'Infrastructure Fund',
				ceilingIdr: 2_500_000_000,
				reservedIdr: 350_000_000,
				disbursedIdr: 820_000_000
			},
			{
				code: 'DAK-SANITASI-2026',
				name: 'Water & Sanitation Grant',
				ceilingIdr: 1_500_000_000,
				reservedIdr: 300_000_000,
				disbursedIdr: 490_000_000
			},
			{
				code: 'RESERVE-MAINT-2026',
				name: 'Asset Maintenance Pool',
				ceilingIdr: 900_000_000,
				reservedIdr: 160_000_000,
				disbursedIdr: 175_000_000
			}
		],
		vendors: [
			{ code: 'VND-001', name: 'CV Karya Tirta Nusantara', hasConflict: false },
			{ code: 'VND-002', name: 'PT Aspal Anti-Pothole Jaya', hasConflict: false },
			{ code: 'VND-004', name: 'PT Tirta Roro Jonggrang', hasConflict: false },
			{ code: 'VND-008', name: 'PT Bendung Lestari', hasConflict: false },
			{ code: 'VND-015', name: 'CV Ordal Abadi (COI)', hasConflict: true }
		],
		projects: [
			{
				id: 'PRJ-001',
				title: 'Stormwater Culvert',
				blueprint: 'drainage',
				category: 'Drainage',
				gridX: 2,
				gridY: 4,
				state: 'Completed',
				progressTicks: 100,
				budgetPoolCode: 'APBD-INFRA-2026',
				estimatedBudgetIdr: 250_000_000,
				contractAmountIdr: 240_000_000,
				orderedQty: 100,
				deliveredQty: 100,
				verifiedQty: 100,
				invoicedQty: 100,
				invoicedAmountIdr: 240_000_000,
				settledAmountIdr: 240_000_000,
				vendorCode: 'VND-001',
				votes: [],
				requiredApprovals: 1,
				stageActors: {
					proposer: 'act-proposer-01',
					reviewer: 'act-budget-01',
					paymentApprover: 'act-treasury-01'
				},
				updatedAt: t0
			},
			{
				id: 'PRJ-002',
				title: 'Arterial Depot',
				blueprint: 'road',
				category: 'Roads',
				gridX: 4,
				gridY: 2,
				state: 'Completed',
				progressTicks: 100,
				budgetPoolCode: 'APBD-INFRA-2026',
				estimatedBudgetIdr: 500_000_000,
				contractAmountIdr: 485_000_000,
				orderedQty: 240,
				deliveredQty: 240,
				verifiedQty: 240,
				invoicedQty: 240,
				invoicedAmountIdr: 485_000_000,
				settledAmountIdr: 485_000_000,
				vendorCode: 'VND-002',
				votes: [],
				requiredApprovals: 1,
				stageActors: { proposer: 'act-proposer-01', paymentApprover: 'act-treasury-01' },
				updatedAt: t0
			},
			{
				id: 'PRJ-003',
				title: 'Composting Yard',
				blueprint: 'sanitation',
				category: 'Sanitation',
				gridX: 6,
				gridY: 2,
				state: 'Completed',
				progressTicks: 100,
				budgetPoolCode: 'DAK-SANITASI-2026',
				estimatedBudgetIdr: 150_000_000,
				contractAmountIdr: 145_000_000,
				orderedQty: 30,
				deliveredQty: 30,
				verifiedQty: 30,
				invoicedQty: 30,
				invoicedAmountIdr: 145_000_000,
				settledAmountIdr: 145_000_000,
				vendorCode: 'VND-001',
				votes: [],
				requiredApprovals: 1,
				stageActors: { proposer: 'act-proposer-01', paymentApprover: 'act-treasury-01' },
				updatedAt: t0
			},
			{
				id: 'PRJ-004',
				title: 'Clean Water Plant',
				blueprint: 'water',
				category: 'Water',
				gridX: 2,
				gridY: 6,
				state: 'OnHold',
				progressTicks: 80,
				budgetPoolCode: 'DAK-SANITASI-2026',
				estimatedBudgetIdr: 300_000_000,
				contractAmountIdr: 290_000_000,
				orderedQty: 60,
				deliveredQty: 60,
				verifiedQty: 48,
				invoicedQty: 60,
				invoicedAmountIdr: 290_000_000,
				settledAmountIdr: null,
				vendorCode: 'VND-004',
				votes: [],
				requiredApprovals: 1,
				stageActors: {
					proposer: 'act-proposer-01',
					reviewer: 'act-budget-01',
					procurementSelector: 'act-proc-01',
					contractAuthorizer: 'act-contract-01',
					deliverySubmitter: 'act-submitter-01',
					verifier: 'act-verifier-01'
				},
				dilemma: {
					kind: 'inflated_invoice',
					headline: '3-Way Match Discrepancy (Mark-Up)',
					detail:
						'Vendor billed 60 filtration units (Rp 290M via DAK-SANITASI), but field telemetry & BAST verified only 48 units operating.',
					verifiedQty: 48,
					billedQty: 60,
					adjustedAmountIdr: 232_000_000
				},
				updatedAt: t0
			},
			{
				id: 'PRJ-005',
				title: 'Solar Corridor Grid',
				blueprint: 'lighting',
				category: 'Lighting',
				gridX: 4,
				gridY: 4,
				state: 'Completed',
				progressTicks: 100,
				budgetPoolCode: 'APBD-INFRA-2026',
				estimatedBudgetIdr: 100_000_000,
				contractAmountIdr: 95_000_000,
				orderedQty: 25,
				deliveredQty: 25,
				verifiedQty: 25,
				invoicedQty: 25,
				invoicedAmountIdr: 95_000_000,
				settledAmountIdr: 95_000_000,
				vendorCode: 'VND-001',
				votes: [],
				requiredApprovals: 1,
				stageActors: { proposer: 'act-proposer-01', paymentApprover: 'act-treasury-01' },
				updatedAt: t0
			},
			{
				id: 'PRJ-006',
				title: 'Canal Span Bridge',
				blueprint: 'bridge',
				category: 'Bridges',
				gridX: 3,
				gridY: 5,
				state: 'Completed',
				progressTicks: 100,
				budgetPoolCode: 'RESERVE-MAINT-2026',
				estimatedBudgetIdr: 180_000_000,
				contractAmountIdr: 175_000_000,
				orderedQty: 20,
				deliveredQty: 20,
				verifiedQty: 20,
				invoicedQty: 20,
				invoicedAmountIdr: 175_000_000,
				settledAmountIdr: 175_000_000,
				vendorCode: 'VND-002',
				votes: [],
				requiredApprovals: 1,
				stageActors: { proposer: 'act-proposer-01', paymentApprover: 'act-treasury-01' },
				updatedAt: t0
			},
			{
				id: 'PRJ-007',
				title: 'Public Market Bay',
				blueprint: 'sanitation',
				category: 'Sanitation',
				gridX: 5,
				gridY: 4,
				state: 'Completed',
				progressTicks: 100,
				budgetPoolCode: 'DAK-SANITASI-2026',
				estimatedBudgetIdr: 220_000_000,
				contractAmountIdr: 210_000_000,
				orderedQty: 40,
				deliveredQty: 40,
				verifiedQty: 40,
				invoicedQty: 40,
				invoicedAmountIdr: 210_000_000,
				settledAmountIdr: 210_000_000,
				vendorCode: 'VND-001',
				votes: [],
				requiredApprovals: 1,
				stageActors: { proposer: 'act-proposer-01', paymentApprover: 'act-treasury-01' },
				updatedAt: t0
			},
			{
				id: 'PRJ-008',
				title: 'Flood Basin Gate',
				blueprint: 'drainage',
				category: 'Drainage',
				gridX: 4,
				gridY: 6,
				state: 'InProgress',
				progressTicks: 60,
				budgetPoolCode: 'APBD-INFRA-2026',
				estimatedBudgetIdr: 350_000_000,
				contractAmountIdr: 340_000_000,
				orderedQty: 50,
				deliveredQty: null,
				verifiedQty: null,
				invoicedQty: null,
				invoicedAmountIdr: null,
				settledAmountIdr: null,
				vendorCode: 'VND-008',
				votes: [],
				requiredApprovals: 1,
				stageActors: {
					proposer: 'act-proposer-01',
					reviewer: 'act-budget-01',
					procurementSelector: 'act-proc-01',
					contractAuthorizer: 'act-contract-01'
				},
				updatedAt: t0
			},
			{
				id: 'PRJ-009',
				title: 'District School Wing',
				blueprint: 'school',
				category: 'EducationFacilities',
				gridX: 2,
				gridY: 1,
				state: 'UnderReview',
				progressTicks: 18,
				budgetPoolCode: 'RESERVE-MAINT-2026',
				estimatedBudgetIdr: 160_000_000,
				contractAmountIdr: null,
				orderedQty: 16,
				deliveredQty: null,
				verifiedQty: null,
				invoicedQty: null,
				invoicedAmountIdr: null,
				settledAmountIdr: null,
				vendorCode: null,
				votes: ['act-proc-01'],
				requiredApprovals: 2,
				stageActors: { proposer: 'act-proposer-01' },
				updatedAt: t0
			},
			{
				id: 'PRJ-010',
				title: 'Community Clinic',
				blueprint: 'clinic',
				category: 'HealthFacilities',
				gridX: 4,
				gridY: 1,
				state: 'Completed',
				progressTicks: 100,
				budgetPoolCode: 'DAK-SANITASI-2026',
				estimatedBudgetIdr: 140_000_000,
				contractAmountIdr: 135_000_000,
				orderedQty: 12,
				deliveredQty: 12,
				verifiedQty: 12,
				invoicedQty: 12,
				invoicedAmountIdr: 135_000_000,
				settledAmountIdr: 135_000_000,
				vendorCode: 'VND-001',
				votes: [],
				requiredApprovals: 1,
				stageActors: { proposer: 'act-proposer-01', paymentApprover: 'act-treasury-01' },
				updatedAt: t0
			}
		],
		auditEvents: [],
		ledgerEntries: [
			{
				id: 'JE-001',
				projectId: 'PRJ-001',
				description: 'Settle Stormwater Culvert',
				debitAccount: 'EXPENSE:PUBLIC_WORKS',
				creditAccount: 'TREASURY:CASH',
				amountIdr: 240_000_000,
				postedAt: t0
			},
			{
				id: 'JE-002',
				projectId: 'PRJ-002',
				description: 'Settle Arterial Depot',
				debitAccount: 'EXPENSE:PUBLIC_WORKS',
				creditAccount: 'TREASURY:CASH',
				amountIdr: 485_000_000,
				postedAt: t0
			},
			{
				id: 'JE-003',
				projectId: 'PRJ-004',
				description: 'Reserve Clean Water Allocation',
				debitAccount: 'TREASURY:AVAILABLE',
				creditAccount: 'ENCUMBRANCE:RESERVED',
				amountIdr: 300_000_000,
				postedAt: t0
			}
		],
		publicPins: [
			{
				id: 'PIN-001',
				gridX: 1,
				gridY: 6,
				note: 'Warga RT 04 waiting for Clean Water Plant pressure (12 missing filter units)',
				createdAt: t0
			}
		],
		walkers: [
			{ id: 'w-1', kind: 'citizen', x: 0.5, y: 3.35, dirX: 1, dirY: 0 },
			{ id: 'w-2', kind: 'truck', x: 3.35, y: 0.8, dirX: 0, dirY: 1 },
			{ id: 'w-3', kind: 'citizen', x: 6.2, y: 3.65, dirX: -1, dirY: 0 },
			{ id: 'w-4', kind: 'inspector', x: 3.35, y: 5.5, dirX: 0, dirY: 1 },
			{ id: 'w-5', kind: 'citizen', x: 4.8, y: 3.35, dirX: 1, dirY: 0 },
			{ id: 'w-6', kind: 'truck', x: 1.6, y: 3.65, dirX: -1, dirY: 0 }
		],
		signals: []
	};

	world = appendAudit(world, {
		eventType: 'DistrictBootstrapped',
		actorId: 'system',
		actorType: 'Human',
		resourceId: 'DIST-NUSANTARA',
		action: 'InitWorld',
		prevState: null,
		newState: 'Running',
		outcome: 'Allow',
		reasonCode: 'POLICY_CHECKS_PASSED'
	});
	world = appendAudit(world, {
		eventType: 'ThreeWayMismatchHeld',
		actorId: 'act-submitter-01',
		actorType: 'Human',
		resourceId: 'PRJ-004',
		action: 'SubmitInvoice',
		prevState: 'Verification',
		newState: 'OnHold',
		outcome: 'OnHoldTriggered',
		reasonCode: 'QUANTITY_EXCEEDS_VERIFIED_DELIVERY'
	});

	return world;
}

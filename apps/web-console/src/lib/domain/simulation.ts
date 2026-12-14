import { appendAudit, verifyAuditChain } from './audit';
import { actorByRole, BLUEPRINT_CATALOG } from './catalog';
import { computePoolAvailable, computeTrialBalanceNet, formatIdrCompact } from './ledger';
import { evaluatePolicy, type PolicyOperation } from './policy';
import { createInitialCity } from './seed';
import type {
	BlueprintKind,
	CityWorld,
	CivicProject,
	FloatingSignal,
	LedgerEntry,
	ProjectState,
	PublicProjectView,
	SimActor,
	WalkerEntity
} from './types';

export type CityAction =
	| { type: 'PROPOSE_PARCEL'; gridX: number; gridY: number; blueprint: BlueprintKind; actor?: SimActor }
	| { type: 'CAST_VOTE'; projectId: string; voter?: SimActor }
	| { type: 'ADVANCE_PROJECT'; projectId: string; overrideActor?: SimActor }
	| { type: 'RESOLVE_DILEMMA'; projectId: string; upholdRule: boolean; adjustedQty?: number }
	| { type: 'RUN_AI_PLANNER' }
	| { type: 'DROP_PUBLIC_PIN'; gridX: number; gridY: number; note: string }
	| { type: 'TICK_ECONOMY' }
	| { type: 'TAMPER_AUDIT_DEMO' }
	| { type: 'RESET_WORLD' };

function pushSignal(
	world: CityWorld,
	gridX: number,
	gridY: number,
	text: string,
	tone: FloatingSignal['tone']
): FloatingSignal[] {
	const nextSig: FloatingSignal = {
		id: world.tick * 1000 + (world.signals.length % 999),
		gridX,
		gridY,
		text,
		tone,
		createdAtTick: world.tick
	};
	return [...world.signals.slice(-3), nextSig];
}

function denyAndAudit(
	world: CityWorld,
	actor: SimActor,
	action: string,
	prj: CivicProject,
	reasonCode: string,
	outcome: 'Deny' | 'RequireHumanApproval',
	uiText: string
): CityWorld {
	const next = appendAudit(world, {
		eventType: `${action}Blocked`,
		actorId: actor.id,
		actorType: actor.isAgent ? 'Agent' : 'Human',
		resourceId: prj.id,
		action,
		prevState: prj.state,
		newState: null,
		outcome,
		reasonCode
	});
	return {
		...next,
		signals: pushSignal(next, prj.gridX, prj.gridY, uiText, 'deny')
	};
}

export function hasRoadAccess(world: CityWorld, gx: number, gy: number, bp?: BlueprintKind): boolean {
	if (bp === 'bridge' && world.terrain[gy]?.[gx] === 'canal') return true;
	const neighbors = [
		[gx - 1, gy],
		[gx + 1, gy],
		[gx, gy - 1],
		[gx, gy + 1]
	];
	return neighbors.some(([nx, ny]) => {
		const t = world.terrain[ny]?.[nx];
		return t === 'road' || (bp === 'drainage' && t === 'canal');
	});
}

function moveWalkers(world: CityWorld): WalkerEntity[] {
	return world.walkers.map((w) => {
		let nx = w.x + w.dirX * 0.14;
		let ny = w.y + w.dirY * 0.14;
		const tx = Math.floor(nx);
		const ty = Math.floor(ny);

		const onRoad =
			tx >= 0 &&
			ty >= 0 &&
			tx < world.mapSize &&
			ty < world.mapSize &&
			(world.terrain[ty][tx] === 'road' || (tx === 3 && ty === 5));

		if (!onRoad) {
			return { ...w, dirX: -w.dirX, dirY: -w.dirY };
		}
		return { ...w, x: nx, y: ny };
	});
}

export function dispatchCityAction(world: CityWorld, action: CityAction): CityWorld {
	switch (action.type) {
		case 'RESET_WORLD':
			return createInitialCity();

		case 'TAMPER_AUDIT_DEMO': {
			if (world.auditEvents.length === 0) return world;
			return {
				...world,
				auditEvents: world.auditEvents.map((ev, idx) =>
					idx === 0 ? { ...ev, reasonCode: 'TAMPERED_ENTRY' } : ev
				)
			};
		}

		case 'DROP_PUBLIC_PIN': {
			const pin = {
				id: `PIN-${String(world.publicPins.length + 1).padStart(3, '0')}`,
				gridX: action.gridX,
				gridY: action.gridY,
				note: action.note.trim() || 'Resident infrastructure inspection request',
				createdAt: `T${String(world.tick).padStart(4, '0')}`
			};
			return {
				...world,
				publicPins: [pin, ...world.publicPins],
				signals: pushSignal(world, action.gridX, action.gridY, 'Public Pin Dropped (0 PII)', 'ok')
			};
		}

		case 'PROPOSE_PARCEL': {
			const { gridX, gridY, blueprint } = action;
			const actor = action.actor ?? actorByRole('Proposer');
			if (gridX < 0 || gridY < 0 || gridX >= world.mapSize || gridY >= world.mapSize) return world;
			const terrain = world.terrain[gridY][gridX];
			if ((terrain === 'canal' && blueprint !== 'bridge') || terrain === 'road') {
				return {
					...world,
					signals: pushSignal(world, gridX, gridY, 'Invalid Terrain', 'deny')
				};
			}
			if (world.projects.some((p) => p.gridX === gridX && p.gridY === gridY)) {
				return {
					...world,
					signals: pushSignal(world, gridX, gridY, 'Parcel Occupied', 'deny')
				};
			}
			if (!hasRoadAccess(world, gridX, gridY, blueprint)) {
				return {
					...world,
					signals: pushSignal(world, gridX, gridY, 'Needs Road Access', 'deny')
				};
			}
			const ev = evaluatePolicy(actor, 'ProposeProject');
			if (ev.outcome !== 'Allow') {
				return {
					...world,
					signals: pushSignal(world, gridX, gridY, ev.reasonCode, 'deny')
				};
			}
			const spec = BLUEPRINT_CATALOG[blueprint];
			const id = `PRJ-${String(world.projects.length + 1).padStart(3, '0')}`;
			const prj: CivicProject = {
				id,
				title: `${spec.label} #${world.projects.length + 1}`,
				blueprint,
				category: spec.category,
				gridX,
				gridY,
				state: 'Proposed',
				progressTicks: 10,
				budgetPoolCode: spec.defaultPool,
				estimatedBudgetIdr: spec.costIdr,
				contractAmountIdr: null,
				orderedQty: spec.orderedQty,
				deliveredQty: null,
				verifiedQty: null,
				invoicedQty: null,
				invoicedAmountIdr: null,
				settledAmountIdr: null,
				vendorCode: null,
				votes: [],
				requiredApprovals: 2,
				stageActors: { proposer: actor.id },
				updatedAt: `T${String(world.tick).padStart(4, '0')}`
			};
			const next = appendAudit(
				{ ...world, projects: [...world.projects, prj] },
				{
					eventType: 'ProjectProposed',
					actorId: actor.id,
					actorType: actor.isAgent ? 'Agent' : 'Human',
					resourceId: id,
					action: 'ProposeProject',
					prevState: null,
					newState: 'Proposed',
					outcome: 'Allow',
					reasonCode: 'POLICY_CHECKS_PASSED'
				}
			);
			return {
				...next,
				signals: pushSignal(next, gridX, gridY, `Proposed ${formatIdrCompact(spec.costIdr)}`, 'ok')
			};
		}

		case 'CAST_VOTE': {
			const prj = world.projects.find((p) => p.id === action.projectId);
			if (!prj) return world;
			const voter = action.voter ?? actorByRole('IndependentVerifier');
			const ev = evaluatePolicy(voter, 'CastVote', prj);
			if (ev.outcome !== 'Allow') {
				return denyAndAudit(world, voter, 'CastVote', prj, ev.reasonCode, ev.outcome, ev.reasonCode);
			}
			if (prj.votes.includes(voter.id)) {
				return {
					...world,
					signals: pushSignal(world, prj.gridX, prj.gridY, 'Already Voted', 'deny')
				};
			}
			const projects = world.projects.map((p) =>
				p.id === prj.id
					? {
							...p,
							state: p.state === 'Proposed' ? ('UnderReview' as ProjectState) : p.state,
							votes: [...p.votes, voter.id],
							progressTicks: 18
						}
					: p
			);
			const next = appendAudit(
				{ ...world, projects },
				{
					eventType: 'GovernanceVoteCast',
					actorId: voter.id,
					actorType: 'Human',
					resourceId: prj.id,
					action: 'CastVote',
					prevState: prj.state,
					newState: 'UnderReview',
					outcome: 'Allow',
					reasonCode: 'POLICY_CHECKS_PASSED'
				}
			);
			return {
				...next,
				signals: pushSignal(next, prj.gridX, prj.gridY, 'Quorum Vote +1', 'ok')
			};
		}

		case 'RESOLVE_DILEMMA': {
			const prj = world.projects.find((p) => p.id === action.projectId);
			if (!prj || !prj.dilemma) return world;
			const dilemma = prj.dilemma;

			if (dilemma.kind === 'coi_bid') {
				const officer = actorByRole('ProcurementOfficer');
				if (!action.upholdRule) {
					const conflicted = world.vendors.find((v) => v.hasConflict)!;
					const ev = evaluatePolicy(officer, 'SelectVendor', prj, conflicted);
					return denyAndAudit(
						world,
						officer,
						'SelectVendor',
						prj,
						ev.reasonCode,
						ev.outcome === 'Allow' ? 'Deny' : ev.outcome,
						'Blocked: Vendor Conflict!'
					);
				}
				const cleanVendor = world.vendors[0];
				const projects = world.projects.map((p) =>
					p.id === prj.id
						? {
								...p,
								state: 'Procurement' as ProjectState,
								vendorCode: cleanVendor.code,
								dilemma: undefined,
								progressTicks: 54
							}
						: p
				);
				const next = appendAudit(
					{ ...world, projects, trust: Math.min(100, world.trust + 3) },
					{
						eventType: 'ConflictVendorRejected',
						actorId: officer.id,
						actorType: 'Human',
						resourceId: prj.id,
						action: 'RejectConflictedBid',
						prevState: prj.state,
						newState: 'Procurement',
						outcome: 'Allow',
						reasonCode: 'VENDOR_CONFLICT_OF_INTEREST'
					}
				);
				return {
					...next,
					signals: pushSignal(next, prj.gridX, prj.gridY, 'COI Rejected (+3% Trust)', 'ok')
				};
			}

			if (dilemma.kind === 'ai_override') {
				const bot = actorByRole('AgentBudget');
				if (!action.upholdRule) {
					const ev = evaluatePolicy(bot, 'AuthorizeAndSettle', prj);
					return denyAndAudit(
						world,
						bot,
						'AuthorizeAndSettle',
						prj,
						ev.reasonCode,
						ev.outcome === 'Allow' ? 'RequireHumanApproval' : ev.outcome,
						'Blocked: AI Cannot Auto-Pay'
					);
				}
				const projects = world.projects.map((p) =>
					p.id === prj.id ? { ...p, dilemma: undefined } : p
				);
				const next = appendAudit(
					{ ...world, projects, trust: Math.min(100, world.trust + 2) },
					{
						eventType: 'AgentOverrideBlocked',
						actorId: bot.id,
						actorType: 'Agent',
						resourceId: prj.id,
						action: 'RequireHumanSignOff',
						prevState: prj.state,
						newState: prj.state,
						outcome: 'RequireHumanApproval',
						reasonCode: 'AGENT_CLASS3_HUMAN_APPROVAL_REQUIRED'
					}
				);
				return {
					...next,
					signals: pushSignal(next, prj.gridX, prj.gridY, 'Human Gate Preserved', 'ok')
				};
			}

			// inflated_invoice
			const treasury = actorByRole('TreasuryApprover');
			const maxQty = dilemma.verifiedQty ?? prj.verifiedQty ?? prj.orderedQty;
			const targetQty = action.upholdRule ? maxQty : (action.adjustedQty ?? maxQty);
			if (targetQty > maxQty || targetQty <= 0) {
				const next = appendAudit(world, {
					eventType: 'ThreeWayMismatchHeld',
					actorId: treasury.id,
					actorType: 'Human',
					resourceId: prj.id,
					action: 'VerifyThreeWayMatch',
					prevState: 'OnHold',
					newState: 'OnHold',
					outcome: 'OnHoldTriggered',
					reasonCode: 'QUANTITY_EXCEEDS_VERIFIED_DELIVERY'
				});
				return {
					...next,
					signals: pushSignal(next, prj.gridX, prj.gridY, `Held: Qty > ${maxQty}`, 'warn')
				};
			}
			const baseAmt = prj.contractAmountIdr ?? prj.estimatedBudgetIdr;
			const adjAmt = Math.round((baseAmt * targetQty) / prj.orderedQty);
			const projects = world.projects.map((p) =>
				p.id === prj.id
					? {
							...p,
							state: 'InvoiceMatched' as ProjectState,
							invoicedQty: targetQty,
							invoicedAmountIdr: adjAmt,
							dilemma: undefined,
							progressTicks: 95
						}
					: p
			);
			const next = appendAudit(
				{ ...world, projects, trust: Math.min(100, world.trust + 4) },
				{
					eventType: 'ThreeWayMatchResolved',
					actorId: treasury.id,
					actorType: 'Human',
					resourceId: prj.id,
					action: 'AdjustToVerifiedQty',
					prevState: 'OnHold',
					newState: 'InvoiceMatched',
					outcome: 'Allow',
					reasonCode: 'POLICY_CHECKS_PASSED'
				}
			);
			return {
				...next,
				signals: pushSignal(next, prj.gridX, prj.gridY, 'Adjusted & Matched!', 'ok')
			};
		}

		case 'ADVANCE_PROJECT': {
			return advanceProjectStep(world, action.projectId, action.overrideActor);
		}

		case 'RUN_AI_PLANNER': {
			const planner = actorByRole('AgentPlanner');
			const candidates: Array<[number, number]> = [];
			for (let y = 0; y < world.mapSize; y++) {
				for (let x = 0; x < world.mapSize; x++) {
					if (
						world.terrain[y][x] === 'grass' &&
						!world.projects.some((p) => p.gridX === x && p.gridY === y) &&
						hasRoadAccess(world, x, y)
					) {
						candidates.push([x, y]);
					}
				}
			}
			if (candidates.length === 0) return world;
			const [gx, gy] = candidates[world.tick % candidates.length];
			const bps: BlueprintKind[] = ['lighting', 'clinic', 'drainage', 'sanitation', 'water'];
			const bp = bps[world.tick % bps.length];
			return dispatchCityAction(world, {
				type: 'PROPOSE_PARCEL',
				gridX: gx,
				gridY: gy,
				blueprint: bp,
				actor: planner
			});
		}

		case 'TICK_ECONOMY': {
			const nextTick = world.tick + 1;
			let w: CityWorld = {
				...world,
				tick: nextTick,
				walkers: moveWalkers(world),
				signals: world.signals.filter((s) => nextTick - s.createdAtTick < 14)
			};

			// Auto-advance construction phases cleanly through PolicyEngine + AuditEvent
			const readyIds = w.projects
				.filter((p) => !p.dilemma && (p.state === 'Contracted' || p.state === 'InProgress'))
				.map((p) => p.id);
			for (const id of readyIds) {
				const prj = w.projects.find((p) => p.id === id);
				if (!prj) continue;
				if (prj.state === 'Contracted' || prj.progressTicks >= 80) {
					w = advanceProjectStep(w, id);
				} else {
					w = {
						...w,
						projects: w.projects.map((p) =>
							p.id === id ? { ...p, progressTicks: Math.min(82, p.progressTicks + 8) } : p
						)
					};
				}
			}

			// Spawn authentic governance dilemmas on active builds during simulation ticks
			w = {
				...w,
				projects: w.projects.map((p) => {
					if (p.dilemma) return p;
					if (p.state === 'Funded' && nextTick % 7 === 0) {
						return {
							...p,
							dilemma: {
								kind: 'coi_bid',
								headline: 'Irregular Insider Bid',
								detail:
									'An insider bidder with a staff relationship offered a steep discount. Reject to enforce fair bidding or try allowing it.'
							}
						};
					}
					if (p.state === 'InvoiceMatched' && nextTick % 11 === 0) {
						return {
							...p,
							dilemma: {
								kind: 'ai_override',
								headline: 'Automated Payout Request',
								detail:
									'An automated treasury worker tried to settle payment without human sign-off. Require human approval or test allowing auto-pay.'
							}
						};
					}
					return p;
				})
			};

			// Every 5 ticks: municipal tax income from Completed facilities via exact Double-Entry Journal
			if (nextTick % 5 === 0) {
				const completedCount = w.projects.filter((p) => p.state === 'Completed').length;
				const taxAmount = completedCount * 2_500_000;
				if (taxAmount > 0) {
					const poolTarget = w.budgetPools[0];
					const taxEntry: LedgerEntry = {
						id: `JE-${String(w.ledgerEntries.length + 1).padStart(3, '0')}`,
						projectId: 'CITY-TAX',
						description: `Cycle ${nextTick} municipal tax revenue (${completedCount} assets)`,
						debitAccount: 'TAX:REVENUE_COLLECTED',
						creditAccount: 'TREASURY:POOL_CEILING',
						amountIdr: taxAmount,
						postedAt: `T${String(nextTick).padStart(4, '0')}`
					};
					w = {
						...w,
						budgetPools: w.budgetPools.map((b) =>
							b.code === poolTarget.code ? { ...b, ceilingIdr: b.ceilingIdr + taxAmount } : b
						),
						ledgerEntries: [...w.ledgerEntries, taxEntry]
					};
				}
			}

			// Every 6 ticks: unresolved OnHold cases slowly erode citizen trust
			if (nextTick % 6 === 0) {
				const holds = w.projects.filter((p) => p.state === 'OnHold').length;
				if (holds > 0) {
					w = { ...w, trust: Math.max(25, w.trust - holds) };
				}
			}

			return w;
		}
	}
}

interface TransitionSpec {
	op: PolicyOperation;
	defaultRole: SimActor['role'];
	nextState: ProjectState;
	progress: number;
}

const SIMPLE_TRANSITIONS: Partial<Record<ProjectState, TransitionSpec>> = {
	Funded: { op: 'SelectVendor', defaultRole: 'ProcurementOfficer', nextState: 'Procurement', progress: 52 },
	Procurement: {
		op: 'AuthorizeContract',
		defaultRole: 'ContractingOfficer',
		nextState: 'Contracted',
		progress: 64
	},
	Contracted: {
		op: 'SubmitDelivery',
		defaultRole: 'DeliverySubmitter',
		nextState: 'InProgress',
		progress: 70
	},
	InProgress: {
		op: 'VerifyDelivery',
		defaultRole: 'IndependentVerifier',
		nextState: 'Verification',
		progress: 88
	},
	Verification: {
		op: 'SubmitInvoice',
		defaultRole: 'DeliverySubmitter',
		nextState: 'InvoiceMatched',
		progress: 95
	}
};

function advanceProjectStep(
	world: CityWorld,
	projectId: string,
	overrideActor?: SimActor
): CityWorld {
	const prj = world.projects.find((p) => p.id === projectId);
	if (!prj) return world;
	const tLabel = `T${String(world.tick).padStart(4, '0')}`;

	if (prj.state === 'OnHold') {
		return dispatchCityAction(world, {
			type: 'RESOLVE_DILEMMA',
			projectId: prj.id,
			upholdRule: true
		});
	}

	if (prj.state === 'Proposed' || prj.state === 'UnderReview') {
		if (prj.votes.length < prj.requiredApprovals) {
			return {
				...world,
				signals: pushSignal(
					world,
					prj.gridX,
					prj.gridY,
					`Need Quorum (${prj.votes.length}/${prj.requiredApprovals})`,
					'warn'
				)
			};
		}
		const actor = overrideActor ?? actorByRole('BudgetAuthority');
		const ev = evaluatePolicy(actor, 'ApproveReview', prj);
		if (ev.outcome !== 'Allow') {
			return denyAndAudit(world, actor, 'ApproveReview', prj, ev.reasonCode, ev.outcome, ev.reasonCode);
		}
		const projects = world.projects.map((p) =>
			p.id === prj.id
				? {
						...p,
						state: 'Approved' as ProjectState,
						progressTicks: 28,
						stageActors: { ...p.stageActors, reviewer: actor.id },
						updatedAt: tLabel
					}
				: p
		);
		const next = appendAudit(
			{ ...world, projects },
			{
				eventType: 'ProjectApproved',
				actorId: actor.id,
				actorType: 'Human',
				resourceId: prj.id,
				action: 'ApproveReview',
				prevState: prj.state,
				newState: 'Approved',
				outcome: 'Allow',
				reasonCode: 'POLICY_CHECKS_PASSED'
			}
		);
		return { ...next, signals: pushSignal(next, prj.gridX, prj.gridY, 'Approved', 'ok') };
	}

	if (prj.state === 'Approved') {
		const actor = overrideActor ?? actorByRole('BudgetAuthority');
		const pool = world.budgetPools.find((b) => b.code === prj.budgetPoolCode);
		const avail = pool ? computePoolAvailable(pool) : 0;
		const ev = evaluatePolicy(actor, 'ReserveBudget', prj, undefined, prj.estimatedBudgetIdr, avail);
		if (ev.outcome !== 'Allow') {
			return denyAndAudit(world, actor, 'ReserveBudget', prj, ev.reasonCode, ev.outcome, ev.reasonCode);
		}
		const budgetPools = world.budgetPools.map((b) =>
			b.code === prj.budgetPoolCode ? { ...b, reservedIdr: b.reservedIdr + prj.estimatedBudgetIdr } : b
		);
		const projects = world.projects.map((p) =>
			p.id === prj.id
				? {
						...p,
						state: 'Funded' as ProjectState,
						progressTicks: 40,
						stageActors: { ...p.stageActors, budgetApprover: actor.id },
						updatedAt: tLabel
					}
				: p
		);
		const je: LedgerEntry = {
			id: `JE-${String(world.ledgerEntries.length + 1).padStart(3, '0')}`,
			projectId: prj.id,
			description: `Reserve allocation for ${prj.title}`,
			debitAccount: 'TREASURY:AVAILABLE',
			creditAccount: 'ENCUMBRANCE:RESERVED',
			amountIdr: prj.estimatedBudgetIdr,
			postedAt: tLabel
		};
		const next = appendAudit(
			{ ...world, budgetPools, projects, ledgerEntries: [...world.ledgerEntries, je] },
			{
				eventType: 'BudgetReserved',
				actorId: actor.id,
				actorType: 'Human',
				resourceId: prj.id,
				action: 'ReserveBudget',
				prevState: 'Approved',
				newState: 'Funded',
				outcome: 'Allow',
				reasonCode: 'POLICY_CHECKS_PASSED'
			}
		);
		return { ...next, signals: pushSignal(next, prj.gridX, prj.gridY, 'Budget Reserved', 'ok') };
	}

	const spec = SIMPLE_TRANSITIONS[prj.state];
	if (spec) {
		const actor = overrideActor ?? actorByRole(spec.defaultRole);
		const vendor = spec.op === 'SelectVendor' ? world.vendors[0] : undefined;
		const ev = evaluatePolicy(actor, spec.op, prj, vendor);
		if (ev.outcome !== 'Allow') {
			return denyAndAudit(world, actor, spec.op, prj, ev.reasonCode, ev.outcome, ev.reasonCode);
		}
		const contractAmt =
			spec.op === 'AuthorizeContract' ? Math.round(prj.estimatedBudgetIdr * 0.95) : prj.contractAmountIdr;
		const projects = world.projects.map((p) =>
			p.id === prj.id
				? {
						...p,
						state: spec.nextState,
						progressTicks: spec.progress,
						vendorCode: vendor ? vendor.code : p.vendorCode,
						contractAmountIdr: contractAmt,
						deliveredQty: spec.op === 'SubmitDelivery' ? p.orderedQty : p.deliveredQty,
						verifiedQty: spec.op === 'VerifyDelivery' ? p.orderedQty : p.verifiedQty,
						invoicedQty: spec.op === 'SubmitInvoice' ? (p.verifiedQty ?? p.orderedQty) : p.invoicedQty,
						invoicedAmountIdr:
							spec.op === 'SubmitInvoice' ? (p.contractAmountIdr ?? p.estimatedBudgetIdr) : p.invoicedAmountIdr,
						stageActors: {
							...p.stageActors,
							...(spec.op === 'SelectVendor' ? { procurementSelector: actor.id } : {}),
							...(spec.op === 'AuthorizeContract' ? { contractAuthorizer: actor.id } : {}),
							...(spec.op === 'SubmitDelivery' ? { deliverySubmitter: actor.id } : {}),
							...(spec.op === 'VerifyDelivery' ? { verifier: actor.id } : {})
						},
						updatedAt: tLabel
					}
				: p
		);
		const next = appendAudit(
			{ ...world, projects },
			{
				eventType: `${spec.op}Executed`,
				actorId: actor.id,
				actorType: 'Human',
				resourceId: prj.id,
				action: spec.op,
				prevState: prj.state,
				newState: spec.nextState,
				outcome: 'Allow',
				reasonCode: 'POLICY_CHECKS_PASSED'
			}
		);
		return {
			...next,
			signals: pushSignal(next, prj.gridX, prj.gridY, spec.nextState, 'ok')
		};
	}

	if (prj.state === 'InvoiceMatched') {
		const actor = overrideActor ?? actorByRole('TreasuryApprover');
		const ev = evaluatePolicy(actor, 'AuthorizeAndSettle', prj);
		if (ev.outcome !== 'Allow') {
			return denyAndAudit(world, actor, 'AuthorizeAndSettle', prj, ev.reasonCode, ev.outcome, ev.reasonCode);
		}
		const amt = prj.invoicedAmountIdr ?? prj.contractAmountIdr ?? prj.estimatedBudgetIdr;
		const bp = BLUEPRINT_CATALOG[prj.blueprint];
		const budgetPools = world.budgetPools.map((b) =>
			b.code === prj.budgetPoolCode
				? {
						...b,
						reservedIdr: Math.max(0, b.reservedIdr - prj.estimatedBudgetIdr),
						disbursedIdr: b.disbursedIdr + amt
					}
				: b
		);
		const projects = world.projects.map((p) =>
			p.id === prj.id
				? {
						...p,
						state: 'Completed' as ProjectState,
						progressTicks: 100,
						settledAmountIdr: amt,
						stageActors: { ...p.stageActors, paymentApprover: actor.id },
						updatedAt: tLabel
					}
				: p
		);
		const je: LedgerEntry = {
			id: `JE-${String(world.ledgerEntries.length + 1).padStart(3, '0')}`,
			projectId: prj.id,
			description: `Settle ${prj.title}`,
			debitAccount: 'EXPENSE:PUBLIC_WORKS',
			creditAccount: 'TREASURY:CASH',
			amountIdr: amt,
			postedAt: tLabel
		};
		const next = appendAudit(
			{
				...world,
				population: world.population + bp.popBonus,
				trust: Math.min(100, world.trust + bp.trustBonus),
				budgetPools,
				projects,
				ledgerEntries: [...world.ledgerEntries, je]
			},
			{
				eventType: 'PaymentSettled',
				actorId: actor.id,
				actorType: 'Human',
				resourceId: prj.id,
				action: 'AuthorizeAndSettle',
				prevState: 'InvoiceMatched',
				newState: 'Completed',
				outcome: 'Allow',
				reasonCode: 'POLICY_CHECKS_PASSED'
			}
		);
		return {
			...next,
			signals: pushSignal(next, prj.gridX, prj.gridY, `Built! +${bp.popBonus} Citizens`, 'ok')
		};
	}

	return world;
}

export function toPublicViews(world: CityWorld): PublicProjectView[] {
	return world.projects.map((p) => ({
		projectId: p.id,
		title: p.title,
		category: p.category,
		state: p.state,
		estimatedBudgetIdr: p.estimatedBudgetIdr,
		contractedAmountIdr: p.contractAmountIdr,
		settledAmountIdr: p.settledAmountIdr,
		updatedAt: p.updatedAt
	}));
}

export function buildOcdsJson(world: CityWorld) {
	return {
		version: '1.1',
		license: 'https://opensource.org/licenses/Apache-2.0',
		publisher: { name: 'CIVITAS City Simulator' },
		releases: toPublicViews(world).map((v) => ({
			ocid: `ocds-civitas-${v.projectId}`,
			id: `rel-${v.projectId}`,
			date: v.updatedAt,
			tender: { id: v.projectId, title: v.title, status: v.state },
			planning: { budget: { amount: { amount: v.estimatedBudgetIdr, currency: 'IDR' } } }
		}))
	};
}

export function computeCityMetrics(world: CityWorld) {
	const ceiling = world.budgetPools.reduce((s, b) => s + b.ceilingIdr, 0);
	const reserved = world.budgetPools.reduce((s, b) => s + b.reservedIdr, 0);
	const disbursed = world.budgetPools.reduce((s, b) => s + b.disbursedIdr, 0);
	const completed = world.projects.filter((p) => p.state === 'Completed').length;
	const onHold = world.projects.filter((p) => p.state === 'OnHold').length;
	const chain = verifyAuditChain(world.auditEvents);
	const trial = computeTrialBalanceNet(world.ledgerEntries);
	return {
		ceiling,
		reserved,
		disbursed,
		available: ceiling - reserved - disbursed,
		completed,
		onHold,
		totalProjects: world.projects.length,
		chainValid: chain.valid,
		chainError: chain.error,
		trialNet: trial.net,
		population: world.population,
		trust: world.trust
	};
}

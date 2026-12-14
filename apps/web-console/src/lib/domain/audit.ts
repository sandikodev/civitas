import { sha256Hex } from './sha256';
import type { AuditEvent, CityWorld } from './types';

function hashEvent(e: Omit<AuditEvent, 'eventHash'>): string {
	return sha256Hex(
		`${e.seqNo}|${e.eventType}|${e.actorId}|${e.resourceId}|${e.action}|${e.prevState ?? ''}|${e.newState ?? ''}|${e.outcome}|${e.reasonCode}|${e.timestamp}|${e.prevHash}`
	);
}

export function appendAudit(
	world: CityWorld,
	input: Omit<AuditEvent, 'seqNo' | 'prevHash' | 'eventHash' | 'timestamp'>
): CityWorld {
	const prev = world.auditEvents[world.auditEvents.length - 1];
	const seqNo = prev ? prev.seqNo + 1 : 1;
	const prevHash = prev ? prev.eventHash : 'GENESIS';
	const timestamp = `T${String(world.tick).padStart(4, '0')}`;
	const base = { ...input, seqNo, prevHash, timestamp };
	return {
		...world,
		auditEvents: [...world.auditEvents, { ...base, eventHash: hashEvent(base) }]
	};
}

export function verifyAuditChain(events: AuditEvent[]): { valid: boolean; error?: string } {
	let prevHash = 'GENESIS';
	for (let i = 0; i < events.length; i++) {
		const ev = events[i];
		if (ev.seqNo !== i + 1) return { valid: false, error: `Seq mismatch at #${i + 1}` };
		if (ev.prevHash !== prevHash) return { valid: false, error: `Chain break at #${ev.seqNo}` };
		if (ev.eventHash !== hashEvent(ev)) return { valid: false, error: `Tamper at #${ev.seqNo}` };
		prevHash = ev.eventHash;
	}
	return { valid: true };
}

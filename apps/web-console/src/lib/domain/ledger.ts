import type { BudgetPool, LedgerEntry } from './types';

export function formatIdr(amount: number | null): string {
	if (amount === null) return '—';
	return 'Rp ' + new Intl.NumberFormat('id-ID').format(amount);
}

export function formatIdrCompact(amount: number): string {
	if (amount >= 1_000_000_000) {
		return `Rp ${(amount / 1_000_000_000).toFixed(2)}B`;
	}
	if (amount >= 1_000_000) {
		return `Rp ${Math.round(amount / 1_000_000)}M`;
	}
	return formatIdr(amount);
}

export function computePoolAvailable(pool: BudgetPool): number {
	return pool.ceilingIdr - pool.reservedIdr - pool.disbursedIdr;
}

export function computeTrialBalanceNet(entries: LedgerEntry[]): {
	totalDebits: number;
	totalCredits: number;
	net: number;
} {
	let totalDebits = 0;
	let totalCredits = 0;
	for (const entry of entries) {
		totalDebits += entry.amountIdr;
		totalCredits += entry.amountIdr;
	}
	return {
		totalDebits,
		totalCredits,
		net: totalDebits - totalCredits
	};
}

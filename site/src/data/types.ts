/**
 * Contract between the data step and the pages.
 *
 * The data step reads ../benchmarks/substrate/results/raw/*.json, compares every
 * output with the Rust reference, applies the verdicts and writes SiteData to
 * src/generated/substrate.json. Pages read only that file.
 */

export type WorkloadId = 'matcher' | 'hashing' | 'map';

export type MetricId =
	| 'ac_build_ns'
	| 'ac_scan_ns'
	| 'ahash_ns'
	| 'fxhash_ns'
	| 'bt_insert_ns'
	| 'bt_get_ns'
	| 'bt_remove_ns'
	| 'bt_iter_ns';

export const METRICS: readonly { id: MetricId; label: string; workload: WorkloadId }[] = [
	{ id: 'ac_build_ns', label: 'Matcher build', workload: 'matcher' },
	{ id: 'ac_scan_ns', label: 'Matcher scan', workload: 'matcher' },
	{ id: 'ahash_ns', label: 'aHash', workload: 'hashing' },
	{ id: 'fxhash_ns', label: 'FxHash', workload: 'hashing' },
	{ id: 'bt_insert_ns', label: 'Map insert', workload: 'map' },
	{ id: 'bt_get_ns', label: 'Map get', workload: 'map' },
	{ id: 'bt_remove_ns', label: 'Map remove', workload: 'map' },
	{ id: 'bt_iter_ns', label: 'Ordered walk', workload: 'map' },
];

export const WORKLOAD_LABELS: Record<WorkloadId, string> = {
	matcher: 'Matcher',
	hashing: 'Hashing',
	map: 'Ordered map',
};

export type VerdictId = 'cleared' | 'warming-up' | 'benched';

export const VERDICT_LABELS: Record<VerdictId, string> = {
	cleared: 'Cleared',
	'warming-up': 'Warming up',
	benched: 'Benched',
};

/** One line of the verdict file: a language, a workload and its verdict. */
export interface Verdict {
	/** Language slug, for example "goose". Covers every port variant of that language. */
	language: string;
	workload: WorkloadId;
	verdict: VerdictId;
	/** One or two plain sentences that say why. */
	reason: string;
	/** Public page that supports the verdict. */
	evidence: { label: string; url: string };
	/**
	 * Raw files that record runs on seeds other than the defaults. A "cleared"
	 * verdict needs at least one, and every listed file must exist.
	 */
	extraSeedFiles: string[];
}

/** A port as the harness names it, for example "Goose-pure". */
export interface Port {
	/** Harness name, exactly as in the raw files. */
	id: string;
	/** Name shown on the site. */
	label: string;
	/** Language slug that owns the page and the verdicts. */
	language: string;
}

/** A timing that may be shown, or a benched cell that carries no timing at all. */
export type Cell =
	| { port: string; benched: false; ms: number; ratio: number }
	| { port: string; benched: true };

export interface MetricRow {
	metric: MetricId;
	rustMs: number;
	/** One cell for each port in SessionTable.ports, in the same order. */
	cells: Cell[];
}

export interface SessionTable {
	/** Raw file name without ".json". */
	id: string;
	title: string;
	platform: 'linux' | 'macos';
	rounds: number;
	load1: { min: number; max: number };
	/** Every port except Rust, in alphabetical order of label. Never ordered by speed. */
	ports: Port[];
	rows: MetricRow[];
}

export interface SiteData {
	/** Linux sessions first, then macOS. Within a platform, by id. */
	sessions: SessionTable[];
	verdicts: Verdict[];
}

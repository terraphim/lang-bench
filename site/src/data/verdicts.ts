import { postLink } from './posts';
import type { Port, Verdict, WorkloadId } from './types';

/**
 * Every port the harness can name, except the Rust reference. A raw file that
 * names a port missing from this list stops the build.
 */
export const PORTS: readonly Port[] = [
	{ id: 'Blood', label: 'Blood', language: 'blood' },
	{ id: 'Cleverlang', label: 'Cleverlang -O3', language: 'cleverlang' },
	{ id: 'Cleverlang-O2', label: 'Cleverlang -O2', language: 'cleverlang' },
	{ id: 'Goose', label: 'Goose with C', language: 'goose' },
	{ id: 'Goose-pure', label: 'Goose pure', language: 'goose' },
	{ id: 'Osprey', label: 'Osprey', language: 'osprey' },
	{ id: 'Rattle', label: 'Rattle', language: 'rattle' },
	{ id: 'Rattle-unproved', label: 'Rattle without proofs', language: 'rattle' },
	{ id: 'Strata', label: 'Strata', language: 'strata' },
	{ id: 'Strata-inlined', label: 'Strata inlined', language: 'strata' },
	{ id: 'V', label: 'V', language: 'v' },
];

const SIX = postLink('six');
const RATTLE_TIMED = postLink('timed');
const GOOSE = {
	label: `${postLink('goose').label}, with the correction of 26 December 2026`,
	url: postLink('goose').url,
};

const WORKLOADS: readonly WorkloadId[] = ['matcher', 'hashing', 'map'];

const warmingUp = (
	language: string,
	reason: string,
	evidence: Verdict['evidence'],
	workloads: readonly WorkloadId[] = WORKLOADS,
): Verdict[] =>
	workloads.map((workload) => ({
		language,
		workload,
		verdict: 'warming-up',
		reason,
		evidence,
		extraSeedFiles: [],
	}));

/** The sessions with seed sets A and B hold every port of Blood and Rattle. */
const cleared = (language: string): Verdict[] =>
	WORKLOADS.map((workload) => ({
		language,
		workload,
		verdict: 'cleared',
		reason:
			'Output matches Rust on the default seeds and on seed sets A and B. The raw files record every run.',
		evidence: RATTLE_TIMED,
		extraSeedFiles: ['interleave-seeds-a.json', 'interleave-seeds-b.json'],
	}));

const MATCHED_ELSEWHERE =
	'Output matches Rust on the default seeds. It also matched on other seeds, but those runs are not recorded in the raw files yet.';
const DEFAULT_ONLY = 'Output matches Rust on the default seeds. No other seeds have been run.';

export const VERDICTS: readonly Verdict[] = [
	...cleared('blood'),
	...warmingUp('cleverlang', MATCHED_ELSEWHERE, SIX),
	...warmingUp('goose', DEFAULT_ONLY, GOOSE, ['matcher', 'hashing']),
	{
		language: 'goose',
		workload: 'map',
		verdict: 'benched',
		reason:
			'Our B+ tree matches Rust on the default seeds. On three other seeds it stops with an index-out-of-bounds error, and on a fourth it prints a wrong output. We do not know the cause yet. It may be our library.',
		evidence: GOOSE,
		extraSeedFiles: [],
	},
	...warmingUp('osprey', DEFAULT_ONLY, SIX),
	...cleared('rattle'),
	...warmingUp('strata', MATCHED_ELSEWHERE, SIX),
	...warmingUp('v', DEFAULT_ONLY, SIX),
];

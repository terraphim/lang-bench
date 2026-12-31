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
	{ id: 'Dewdrop', label: 'Dewdrop', language: 'dewdrop' },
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
const DEWDROP = postLink('dewdrop');
const GOOSE_SEEDS = {
	label: 'Goose and Blood with seed set A',
	url: '/results/substrate/#interleave-goose-seeds-a',
};

const WORKLOADS: readonly WorkloadId[] = ['matcher', 'hashing', 'map'];

const warmingUp = (
	language: string,
	reason: string,
	evidence: Verdict['evidence'],
): Verdict[] =>
	WORKLOADS.map((workload) => ({
		language,
		workload,
		verdict: 'warming-up',
		reason,
		evidence,
		extraSeedFiles: [],
	}));

/** Both files must hold every port of the language. The build checks that. */
const cleared = (
	language: string,
	evidence: Verdict['evidence'],
	extraSeedFiles: string[],
): Verdict[] =>
	WORKLOADS.map((workload) => ({
		language,
		workload,
		verdict: 'cleared',
		reason:
			'Output matches Rust on the default seeds and on seed sets A and B. The raw files record every run.',
		evidence,
		extraSeedFiles,
	}));

const RATTLE_SEED_FILES = ['interleave-seeds-a.json', 'interleave-seeds-b.json'];
const GOOSE_SEED_FILES = ['interleave-goose-seeds-a.json', 'interleave-goose-seeds-b.json'];
const DEWDROP_SEED_FILES = ['interleave-dewdrop-seeds-a.json', 'interleave-dewdrop-seeds-b.json'];

const MATCHED_ELSEWHERE =
	'Output matches Rust on the default seeds. It also matched on other seeds, but those runs are not recorded in the raw files yet.';
const DEFAULT_ONLY = 'Output matches Rust on the default seeds. No other seeds have been run.';

export const VERDICTS: readonly Verdict[] = [
	...cleared('blood', RATTLE_TIMED, RATTLE_SEED_FILES),
	...warmingUp('cleverlang', MATCHED_ELSEWHERE, SIX),
	...cleared('dewdrop', DEWDROP, DEWDROP_SEED_FILES),
	...cleared('goose', GOOSE_SEEDS, GOOSE_SEED_FILES),
	...warmingUp('osprey', DEFAULT_ONLY, SIX),
	...cleared('rattle', RATTLE_TIMED, RATTLE_SEED_FILES),
	...warmingUp('strata', MATCHED_ELSEWHERE, SIX),
	...warmingUp('v', DEFAULT_ONLY, SIX),
];

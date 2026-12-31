import type { WorkloadId } from './types';

/**
 * What each published session must contain. The raw files cannot say this about
 * themselves: if every run of a port is lost, the rest still looks complete.
 */
export interface SessionInfo {
	/** Day of the recording, if no post has it. The end of every page shows the newest one. */
	recorded?: string;
	title: string;
	platform: 'linux' | 'macos';
	rounds: number;
	/** Harness names of every port in the session, without Rust. */
	ports: readonly string[];
	/** Outputs of the Rust reference for the seeds of this session. */
	reference: ReferenceOutputs;
	/**
	 * Ports that ran defective code in this session. Their cells stay benched here, also after a
	 * repair, because the session did not time the repaired code.
	 */
	benched?: readonly BenchedCode[];
}

export interface BenchedCode {
	/** Language slug, as in the verdicts. */
	language: string;
	workload: WorkloadId;
}

export interface ReferenceOutputs {
	ac_hits: string;
	hash_sink: string;
	bt_sink: string;
}

/** Default seeds. Source: benchmarks/substrate/METHOD.md, "Sinks and seeds". */
export const DEFAULT_SEED_OUTPUTS: ReferenceOutputs = {
	ac_hits: '841350',
	hash_sink: '11301470468987156445:564254278625338495',
	bt_sink: '44189:20760:1993056232726732516',
};

/** Seed sets A and B. Source: benchmarks/substrate/METHOD.md, "Sinks and seeds". */
const SEED_SET_A: ReferenceOutputs = {
	ac_hits: '841920',
	hash_sink: '10051075873315552006:300594504347704601',
	bt_sink: '44383:14626:13089318882954355711',
};
const SEED_SET_B: ReferenceOutputs = {
	ac_hits: '843700',
	hash_sink: '16841788470046538033:11850651856068733779',
	bt_sink: '43876:10797:10978404095042816444',
};

/** The Goose B+ tree had a defect until 29 December 2026. */
const OLD_GOOSE_MAP: readonly BenchedCode[] = [{ language: 'goose', workload: 'map' }];

const BLOOD_PORTS = ['Blood', 'Goose', 'Goose-pure'];
const RATTLE_PORTS = [...BLOOD_PORTS, 'Rattle', 'Rattle-unproved'];
const SEED_PORTS = ['Blood', 'Rattle', 'Rattle-unproved'];
const DEWDROP_PORTS = ['Blood', 'Rattle', 'Dewdrop'];
const FOUR_LANGUAGES = ['Goose', 'Goose-pure', 'V', 'Osprey', 'Cleverlang', 'Cleverlang-O2'];

/** Rounds and ports. Source: benchmarks/substrate/results/RESULTS.md, "Session records". */
export const SESSIONS: Record<string, SessionInfo> = {
	'interleave-blood-session1': {
		title: 'Blood and Goose, Linux session 1',
		platform: 'linux',
		rounds: 31,
		ports: BLOOD_PORTS,
		reference: DEFAULT_SEED_OUTPUTS,
		benched: OLD_GOOSE_MAP,
	},
	'interleave-blood-session2': {
		title: 'Blood and Goose, Linux session 2',
		platform: 'linux',
		rounds: 11,
		ports: BLOOD_PORTS,
		reference: DEFAULT_SEED_OUTPUTS,
		benched: OLD_GOOSE_MAP,
	},
	'interleave-linux-session1': {
		title: 'Goose, V, Osprey and Cleverlang, Linux session 1',
		platform: 'linux',
		rounds: 11,
		ports: FOUR_LANGUAGES,
		reference: DEFAULT_SEED_OUTPUTS,
		benched: OLD_GOOSE_MAP,
	},
	'interleave-linux-session2': {
		title: 'Goose, V, Osprey and Cleverlang, Linux session 2',
		platform: 'linux',
		rounds: 11,
		ports: FOUR_LANGUAGES,
		reference: DEFAULT_SEED_OUTPUTS,
		benched: OLD_GOOSE_MAP,
	},
	'interleave-rattle-session1': {
		title: 'Rattle, Blood and Goose, Linux session 1',
		platform: 'linux',
		rounds: 31,
		ports: RATTLE_PORTS,
		reference: DEFAULT_SEED_OUTPUTS,
		benched: OLD_GOOSE_MAP,
	},
	'interleave-rattle-session2': {
		title: 'Rattle, Blood and Goose, Linux session 2',
		platform: 'linux',
		rounds: 11,
		ports: RATTLE_PORTS,
		reference: DEFAULT_SEED_OUTPUTS,
		benched: OLD_GOOSE_MAP,
	},
	'interleave-seeds-a': {
		title: 'Rattle and Blood with seed set A, Linux',
		platform: 'linux',
		rounds: 11,
		ports: SEED_PORTS,
		reference: SEED_SET_A,
	},
	'interleave-seeds-b': {
		title: 'Rattle and Blood with seed set B, Linux',
		platform: 'linux',
		rounds: 11,
		ports: SEED_PORTS,
		reference: SEED_SET_B,
	},
	'interleave-goose-session1': {
		title: 'Goose with the repaired B+ tree, Linux session 1',
		recorded: '2026-12-30',
		platform: 'linux',
		rounds: 31,
		ports: BLOOD_PORTS,
		reference: DEFAULT_SEED_OUTPUTS,
	},
	'interleave-goose-session2': {
		title: 'Goose with the repaired B+ tree, Linux session 2',
		recorded: '2026-12-30',
		platform: 'linux',
		rounds: 11,
		ports: BLOOD_PORTS,
		reference: DEFAULT_SEED_OUTPUTS,
	},
	'interleave-goose-seeds-a': {
		title: 'Goose and Blood with seed set A, Linux',
		recorded: '2026-12-30',
		platform: 'linux',
		rounds: 11,
		ports: BLOOD_PORTS,
		reference: SEED_SET_A,
	},
	'interleave-goose-seeds-b': {
		title: 'Goose and Blood with seed set B, Linux',
		recorded: '2026-12-30',
		platform: 'linux',
		rounds: 11,
		ports: BLOOD_PORTS,
		reference: SEED_SET_B,
	},
	'interleave-dewdrop-session1': {
		title: 'Dewdrop, Rattle and Blood, Linux session 1',
		recorded: '2026-12-31',
		platform: 'linux',
		rounds: 31,
		ports: DEWDROP_PORTS,
		reference: DEFAULT_SEED_OUTPUTS,
	},
	'interleave-dewdrop-session2': {
		title: 'Dewdrop, Rattle and Blood, Linux session 2',
		recorded: '2026-12-31',
		platform: 'linux',
		rounds: 11,
		ports: DEWDROP_PORTS,
		reference: DEFAULT_SEED_OUTPUTS,
	},
	'interleave-dewdrop-seeds-a': {
		title: 'Dewdrop, Rattle and Blood with seed set A, Linux',
		recorded: '2026-12-31',
		platform: 'linux',
		rounds: 11,
		ports: DEWDROP_PORTS,
		reference: SEED_SET_A,
	},
	'interleave-dewdrop-seeds-b': {
		title: 'Dewdrop, Rattle and Blood with seed set B, Linux',
		recorded: '2026-12-31',
		platform: 'linux',
		rounds: 11,
		ports: DEWDROP_PORTS,
		reference: SEED_SET_B,
	},
	'interleave-macos-loaded': {
		title: 'Loaded Mac session',
		platform: 'macos',
		rounds: 7,
		ports: ['Goose', 'Goose-pure', 'V', 'Osprey', 'Cleverlang', 'Strata', 'Strata-inlined'],
		reference: DEFAULT_SEED_OUTPUTS,
		benched: OLD_GOOSE_MAP,
	},
};

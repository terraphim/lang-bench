/**
 * What each published session must contain. The raw files cannot say this about
 * themselves: if every run of a port is lost, the rest still looks complete.
 */
export interface SessionInfo {
	title: string;
	platform: 'linux' | 'macos';
	rounds: number;
	/** Harness names of every port in the session, without Rust. */
	ports: readonly string[];
	/** Outputs of the Rust reference for the seeds of this session. */
	reference: ReferenceOutputs;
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

const BLOOD_PORTS = ['Blood', 'Goose', 'Goose-pure'];
const FOUR_LANGUAGES = ['Goose', 'Goose-pure', 'V', 'Osprey', 'Cleverlang', 'Cleverlang-O2'];

/** Rounds and ports. Source: benchmarks/substrate/results/RESULTS.md, "Session records". */
export const SESSIONS: Record<string, SessionInfo> = {
	'interleave-blood-session1': {
		title: 'Blood and Goose, Linux session 1',
		platform: 'linux',
		rounds: 31,
		ports: BLOOD_PORTS,
		reference: DEFAULT_SEED_OUTPUTS,
	},
	'interleave-blood-session2': {
		title: 'Blood and Goose, Linux session 2',
		platform: 'linux',
		rounds: 11,
		ports: BLOOD_PORTS,
		reference: DEFAULT_SEED_OUTPUTS,
	},
	'interleave-linux-session1': {
		title: 'Goose, V, Osprey and Cleverlang, Linux session 1',
		platform: 'linux',
		rounds: 11,
		ports: FOUR_LANGUAGES,
		reference: DEFAULT_SEED_OUTPUTS,
	},
	'interleave-linux-session2': {
		title: 'Goose, V, Osprey and Cleverlang, Linux session 2',
		platform: 'linux',
		rounds: 11,
		ports: FOUR_LANGUAGES,
		reference: DEFAULT_SEED_OUTPUTS,
	},
	'interleave-macos-loaded': {
		title: 'Loaded Mac session',
		platform: 'macos',
		rounds: 7,
		ports: ['Goose', 'Goose-pure', 'V', 'Osprey', 'Cleverlang', 'Strata', 'Strata-inlined'],
		reference: DEFAULT_SEED_OUTPUTS,
	},
};

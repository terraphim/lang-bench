import type { PostId } from './posts';
import { repoFile, repoTree } from './repo';

/** A file or a folder of the repository. */
export interface Source {
	label: string;
	path: string;
}

const RAW = 'benchmarks/substrate/results/raw';
const SUBROSA = 'benchmarks/subrosa';
const SEARCH = 'benchmarks/search-ports';
const LOOP = 'benchmarks/bloodrust-vs-carnage';

/** A name with a dot is a file. Every other path is a folder. */
export const sourceUrl = ({ path }: Source) =>
	path.split('/').at(-1)!.includes('.') ? repoFile(path) : repoTree(path);

/** Sessions that have a log of the run beside the raw file. */
const LOGS: Record<string, string> = {
	'interleave-blood-session1': 'run-blood-session1.log',
	'interleave-blood-session2': 'run-blood-session2.log',
	'interleave-linux-session1': 'run-linux-session1.log',
	'interleave-linux-session2': 'run-linux-session2.log',
};

/** The raw files behind the chart and the table of one session. */
export const sessionSources = (id: string): Source[] => [
	{ label: 'raw data', path: `${RAW}/${id}.json` },
	...(LOGS[id] ? [{ label: 'run log', path: `${RAW}/${LOGS[id]}` }] : []),
];

const session = (id: string, name: string): Source => ({ label: name, path: `${RAW}/${id}.json` });

const HARNESS: Source = {
	label: 'Timing harness',
	path: 'benchmarks/substrate/harness/interleave.py',
};
const REFERENCE: Source = { label: 'Rust reference', path: 'benchmarks/substrate/reference/rust' };
const port = (slug: string, name: string): Source => ({
	label: `${name} port`,
	path: `benchmarks/substrate/ports/${slug}`,
});
const BUILD: Source = { label: 'Build commands', path: 'benchmarks/substrate/ENVIRONMENT.md' };
const HARNESS_NOTE =
	'The two scripts that recorded these sessions. The harness in the repository replaces them. It runs the same programs and does the same output check.';

export interface PostSources {
	code: readonly Source[];
	data: readonly Source[];
	/** What the repository does not have. */
	missing: readonly string[];
}

/** The code and the raw data of every post. */
export const POST_SOURCES: Record<PostId, PostSources> = {
	'bloodrust-carnage': {
		code: [
			{ label: 'Commands for every step', path: `${LOOP}/README.md` },
			{ label: 'Timings and probes on ripgrep', path: `${LOOP}/run.sh` },
		],
		data: [
			{ label: 'Every timed step', path: `${LOOP}/results/raw-timings.tsv` },
			{ label: 'Machine and tool versions', path: `${LOOP}/results/environment.txt` },
			{ label: 'Output of the probes', path: `${LOOP}/results/correctness-probes.txt` },
			{ label: 'Log lines behind the faults', path: `${LOOP}/results/log-excerpts.txt` },
		],
		missing: ['The program carnage.', 'The full logs of each step. We kept excerpts of them.'],
	},
	dewdrop: {
		code: [
			port('dewdrop', 'Dewdrop'),
			{ label: 'Programs for the Rust front end', path: 'benchmarks/substrate/ports/dewdrop/rust-front-end' },
			port('blood', 'Blood'),
			port('rattle', 'Rattle'),
			REFERENCE,
			HARNESS,
			BUILD,
		],
		data: [
			session('interleave-dewdrop-session1', 'Session 1, 31 rounds'),
			session('interleave-dewdrop-session2', 'Session 2, 11 rounds'),
			session('interleave-dewdrop-seeds-a', 'Seed set A, 11 rounds'),
			session('interleave-dewdrop-seeds-b', 'Seed set B, 11 rounds'),
		],
		missing: [
			'The five sessions that failed the control.',
			'The copies of the port with planted faults. The README of the port names each fault.',
			'The two halves of the Rust reference. The README of the port says what each one printed.',
		],
	},
	timed: {
		code: [
			port('rattle', 'Rattle'),
			{ label: 'Comparison of the two builds', path: 'benchmarks/substrate/ports/rattle/compare_builds.py' },
			port('blood', 'Blood'),
			REFERENCE,
			HARNESS,
			BUILD,
		],
		data: [
			session('interleave-rattle-session1', 'Session 1, 31 rounds'),
			session('interleave-rattle-session2', 'Session 2, 11 rounds'),
			session('interleave-seeds-a', 'Seed set A, 11 rounds'),
			session('interleave-seeds-b', 'Seed set B, 11 rounds'),
		],
		missing: [
			'The session on the disturbed core that we threw away.',
			'The logs of the six build timings. The README of the port has the figures.',
		],
	},
	specs: {
		code: [
			{ label: 'Commands for the rows', path: `${SEARCH}/README.md` },
			{ label: 'Program that replays the rows on the original crates', path: `${SEARCH}/reference` },
			{ label: 'Script that writes the 22 rows', path: `${SEARCH}/spec-rows/make_rows.py` },
		],
		data: [
			{ label: 'The four specifications', path: `${SEARCH}/specifications` },
			{ label: 'The 33 wrong requirements', path: `${SEARCH}/results/spec-check.tsv` },
			{ label: 'The 22 rows', path: `${SEARCH}/spec-rows/fff_score_twin.tsv` },
			{ label: 'What each port gives for the 22 rows', path: `${SEARCH}/results/spec-rows.tsv` },
		],
		missing: [
			'The first texts of the specifications. The table of wrong requirements says what each one said.',
			'The scripts that checked the requirements, and the models in Z3, TLA+ and Lean 4.',
			'The source of the three ports. You can run the original side, but not the ports.',
		],
	},
	ports: {
		code: [
			{ label: 'Commands for the original side', path: `${SEARCH}/README.md` },
			{ label: 'Program that replays the rows on the original crates', path: `${SEARCH}/reference` },
			{ label: 'Script that compares two search programs', path: `${SEARCH}/new-inputs/compare_programs.py` },
			{ label: 'Timing script', path: `${SEARCH}/speed` },
		],
		data: [
			{ label: 'The 664 shared rows', path: `${SEARCH}/rows` },
			{ label: 'Shared rows that each port passes', path: `${SEARCH}/results/shared-rows.tsv` },
			{ label: 'Old mistakes put back', path: `${SEARCH}/results/planted-faults.tsv` },
			{ label: 'The 10,000 new cases for Goose', path: `${SEARCH}/results/new-inputs-goose.tsv` },
			{ label: 'The 15,480 score pairs', path: `${SEARCH}/new-inputs/score-pairs.tsv` },
			{ label: 'Timings on one core', path: `${SEARCH}/results/speed-one-core.json` },
			{ label: 'Timings on two cores', path: `${SEARCH}/results/speed-two-cores.json` },
			{ label: 'The agent work', path: `${SEARCH}/results/agent-work.tsv` },
		],
		missing: [
			'The source of the three ports. You can run the original side, but not the ports.',
			'The review comments behind the counts of findings.',
		],
	},
	subrosa: {
		code: [
			{ label: 'Commands for every step', path: `${SUBROSA}/README.md` },
			{ label: 'Timings on ripgrep', path: `${SUBROSA}/ripgrep.sh` },
			{ label: 'The nine attempts to fool it', path: `${SUBROSA}/probe.sh` },
			{ label: 'The eleven test habits', path: `${SUBROSA}/habits.sh` },
			{ label: 'Reused passes in an open workspace', path: `${SUBROSA}/open-workspace.sh` },
			{ label: 'The same workspace with a fixed time', path: `${SUBROSA}/fixed-clock.sh` },
			{ label: 'Script that makes both tables', path: `${SUBROSA}/summarize.py` },
		],
		data: [
			{ label: 'The five timing rounds', path: `${SUBROSA}/results/ripgrep-rounds-11-15.txt` },
			{ label: 'The false pass', path: `${SUBROSA}/results/probe-plant-h.jsonl` },
			{ label: 'The habit runs', path: `${SUBROSA}/results/habits-runs.txt` },
			{
				label: 'The runs of terraphim-core, 29 December 2026',
				path: `${SUBROSA}/results/2026-12-29-terraphim-core.txt`,
			},
			{
				label: 'The runs with a fixed time, 29 December 2026',
				path: `${SUBROSA}/results/2026-12-29-terraphim-core-fixed-clock.txt`,
			},
			{
				label: 'A new run of the nine attempts, 28 December 2026',
				path: `${SUBROSA}/results/2026-12-28-probe.txt`,
			},
		],
		missing: [
			'The first output of eight of the nine attempts. We did not keep it. The new run holds all nine.',
		],
	},
	blood: {
		code: [port('blood', 'Blood'), port('goose', 'Goose'), REFERENCE, HARNESS, BUILD],
		data: [
			session('interleave-blood-session1', 'Session 1, 31 rounds'),
			session('interleave-blood-session2', 'Session 2, 11 rounds'),
		],
		missing: [
			HARNESS_NOTE,
			'The first recorded outputs for seed sets A and B. The newer files `interleave-seeds-a.json` and `interleave-seeds-b.json` have both sets.',
		],
	},
	rattle: {
		code: [
			{ label: 'Commands for every step', path: 'benchmarks/antt-probe/README.md' },
			{ label: 'Script that runs the 18 probes', path: 'benchmarks/antt-probe/run.sh' },
			{ label: 'The probe projects', path: 'benchmarks/antt-probe/projects' },
			port('goose', 'Goose'),
		],
		data: [
			{ label: 'Log of run 1', path: 'benchmarks/antt-probe/results/2026-12-18-run1.log' },
			{ label: 'Log of run 2', path: 'benchmarks/antt-probe/results/2026-12-18-run2.log' },
			session('interleave-linux-session1', 'Goose timings, session 1'),
			session('interleave-linux-session2', 'Goose timings, session 2'),
		],
		missing: ['Any speed of Rattle in this post. The later post "Rattle, timed" has it.'],
	},
	six: {
		code: [
			port('cleverlang', 'Cleverlang'),
			port('goose', 'Goose'),
			port('osprey', 'Osprey'),
			port('strata', 'Strata'),
			port('v', 'V'),
			REFERENCE,
			HARNESS,
			BUILD,
		],
		data: [
			session('interleave-linux-session1', 'Linux session 1'),
			session('interleave-linux-session2', 'Linux session 2'),
			session('interleave-macos-loaded', 'One session on a loaded Mac'),
		],
		missing: [
			HARNESS_NOTE,
			'The full macOS table. It gives bands over several sessions, and we kept the raw file of one.',
			'The small Cleverlang and Strata programs behind the section on proof reports.',
		],
	},
	goose: {
		code: [
			port('goose', 'Goose'),
			{ label: 'Commands for the package tests', path: 'benchmarks/substrate/testdata/README.md' },
			{ label: 'Program that writes the test vectors', path: 'benchmarks/substrate/corpus' },
			REFERENCE,
			HARNESS,
			BUILD,
		],
		data: [
			{ label: 'Test vectors', path: 'benchmarks/substrate/testdata' },
			session('interleave-goose-session1', 'Repaired tree, session 1'),
			session('interleave-goose-session2', 'Repaired tree, session 2'),
			session('interleave-goose-seeds-a', 'Repaired tree, seed set A'),
			session('interleave-goose-seeds-b', 'Repaired tree, seed set B'),
		],
		missing: [
			'The timings of October 2026. We kept no raw file of them. The December sessions time the same libraries.',
			'The first, slower version of the port. The repository holds the optimised one.',
		],
	},
};

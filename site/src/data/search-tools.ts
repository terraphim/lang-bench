/**
 * Timings of the search programs, read from the raw files of `benchmarks/search-ports`.
 * The medians come from the single runs here, not from the summary in the same file.
 */
import oneCore from '../../../benchmarks/search-ports/results/speed-one-core.json';
import twoCores from '../../../benchmarks/search-ports/results/speed-two-cores.json';

interface Run {
	round: number;
	program: string;
	tree: string;
	query: string;
	ns: number;
}

/** Name in the raw files, and the name that a reader knows. */
export const PROGRAMS = [
	{ raw: 'Rust', name: 'terraphim-grep' },
	{ raw: 'Goose, compiled ahead', name: 'Goose port' },
	{ raw: 'ripgrep', name: 'ripgrep' },
] as const;

const FILES = '--files ';

function median(values: number[]): number {
	const sorted = values.toSorted((a, b) => a - b);
	const middle = sorted.length >> 1;
	return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

function session(id: string, title: string, raw: typeof oneCore) {
	const runs: Run[] = raw.rows;
	// A case that is lost from the runs as a whole is still in the summary.
	const timed = new Set(runs.map((run) => `${run.tree} | ${run.query} | ${run.program}`));
	const lost = Object.keys(raw.summary).filter((key) => !timed.has(key));
	if (lost.length > 0) throw new Error(`${id}: no runs of ${lost.join(', ')}`);
	const cases = [...new Set(runs.map((run) => `${run.tree}\t${run.query}`))]
		.map((key) => key.split('\t') as [string, string])
		// The small folder first, and content before file names. The rest is in alphabetical order.
		.sort(
			([treeA, a], [treeB, b]) =>
				treeB.localeCompare(treeA) ||
				Number(a.startsWith(FILES)) - Number(b.startsWith(FILES)) ||
				a.localeCompare(b, 'en-GB'),
		);
	const rows = cases.map(([tree, query]) => ({
		tree,
		kind: query.startsWith(FILES) ? ('names' as const) : ('content' as const),
		query: query.replace(FILES, ''),
		ms: PROGRAMS.map((program) => {
			const times = runs
				.filter((run) => run.program === program.raw && run.tree === tree && run.query === query)
				.map((run) => run.ns / 1e6);
			if (times.length !== raw.rounds) {
				throw new Error(`${id}: ${times.length} runs of ${program.raw} for ${tree} ${query}`);
			}
			return median(times);
		}),
	}));
	return {
		id,
		title,
		rounds: raw.rounds,
		load: { start: raw.load_start[0]!, end: raw.load_end[0]! },
		rows,
		path: `benchmarks/search-ports/results/speed-${id}.json`,
	};
}

export const SEARCH_SESSIONS = [
	session('one-core', 'One core', oneCore),
	session('two-cores', 'Two cores', twoCores),
];

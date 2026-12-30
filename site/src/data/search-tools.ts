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

/** The Goose port again, but compiled at every start. The page gives its range and no column. */
const COMPILED_EACH_RUN = 'Goose, compiled on each run';

/** The searches of each session, in the order of the page. `names` is a search for file names. */
const CASES = [
	{ tree: 'small', kind: 'content', query: 'error' },
	{ tree: 'small', kind: 'content', query: 'fn' },
	{ tree: 'small', kind: 'content', query: 'needle' },
	{ tree: 'small', kind: 'names', query: 'error' },
	{ tree: 'small', kind: 'names', query: 'needle' },
	{ tree: 'large', kind: 'content', query: 'allocator' },
	{ tree: 'large', kind: 'content', query: 'error' },
	{ tree: 'large', kind: 'content', query: 'fn' },
	{ tree: 'large', kind: 'names', query: 'parser' },
] as const;

function median(values: number[]): number {
	const sorted = values.toSorted((a, b) => a - b);
	const middle = sorted.length >> 1;
	return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

function session(id: string, title: string, raw: typeof oneCore) {
	const runs: Run[] = raw.rows;
	const timed = new Set(runs.map((run) => `${run.tree} ${run.query}`));
	if (timed.size !== CASES.length) {
		throw new Error(`${id}: ${timed.size} searches in the raw file, not ${CASES.length}`);
	}
	const medianOf = (program: string, { tree, kind, query }: (typeof CASES)[number]) => {
		const rawQuery = kind === 'names' ? `--files ${query}` : query;
		const times = runs
			.filter((run) => run.program === program && run.tree === tree && run.query === rawQuery)
			.map((run) => run.ns / 1e6);
		if (times.length !== raw.rounds) {
			throw new Error(`${id}: ${times.length} runs of ${program} for ${tree} ${rawQuery}`);
		}
		return median(times);
	};
	const rows = CASES.map((item) => ({
		...item,
		ms: PROGRAMS.map((program) => medianOf(program.raw, item)),
	}));
	return {
		id,
		title,
		rounds: raw.rounds,
		load: { start: raw.load_start[0]!, end: raw.load_end[0]! },
		rows,
		compiledEachRun: CASES.map((item) => medianOf(COMPILED_EACH_RUN, item)),
		path: `benchmarks/search-ports/results/speed-${id}.json`,
	};
}

export const SEARCH_SESSIONS = [
	session('one-core', 'One core', oneCore),
	session('two-cores', 'Two cores', twoCores),
];

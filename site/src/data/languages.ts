import { postLink } from './posts';

export interface LanguageInfo {
	slug: string;
	name: string;
	ported: string[];
	version: string[];
	limits: string[];
	/** Folder of the source in this repository. */
	source: string;
	articles: { label: string; url: string }[];
}

const six = postLink('six');
const bloodPost = postLink('blood');
const goosePost = postLink('goose');
const rattlePost = postLink('rattle');

export const LANGUAGE_ORDER = [
	'blood',
	'cleverlang',
	'goose',
	'osprey',
	'rust-reference',
	'strata',
	'v',
] as const;

export const LANGUAGES: Record<(typeof LANGUAGE_ORDER)[number], LanguageInfo> = {
	blood: {
		slug: 'blood',
		source: 'benchmarks/substrate/ports/blood',
		name: 'Blood',
		ported: [
			'The port is 957 lines across six `.blood` files.',
			'It uses only the Blood standard library.',
			'It has no `extern`, no FFI, no linked C objects and no `std.Unsafe`.',
			'The ordered map is a flat struct-of-arrays B+ tree with fanout 64 and linked leaves.',
		],
		version: [
			'The December timing sessions used Blood 0.0.20, build `#46d1449e`, on Linux.',
			'A clean build of this tree was checked with Blood 0.0.23, build `#d1b78d0b`, on macOS arm64.',
			'The article also records build `#9858feae` on macOS.',
		],
		limits: [
			'The port reuses one match buffer across the ten timed scans. Rust allocates a fresh vector for each scan.',
			'Keys and patterns use flat byte buffers with side tables, not one vector per key.',
			'The port reads the four optional seed variables.',
		],
		articles: [bloodPost],
	},
	cleverlang: {
		slug: 'cleverlang',
		source: 'benchmarks/substrate/ports/cleverlang',
		name: 'Cleverlang',
		ported: [
			'The port is pure Cleverlang in one file, `bench.clvr`, with 818 lines.',
			'Overflow and bounds checks stay on.',
			'The compiler emits C. One binary uses the default `cc -O2` build.',
			'The other binary uses clang with `-O3`.',
			'Seeds are compile-time constants.',
		],
		version: [
			'The recorded compiler revision is commit `fb453e7a21f1c388cfe776cdb9aeacfe43217e1c`.',
			'No version number is recorded.',
		],
		limits: [
			'Changing the seeds means editing constants in the source and in the Rust reference.',
			'Both measured binaries keep the runtime checks on.',
		],
		articles: [six],
	},
	goose: {
		slug: 'goose',
		source: 'benchmarks/substrate/ports/goose',
		name: 'Goose',
		ported: [
			'The ports are in `bench/*.goose` with the minimal libraries they import.',
			'Goose with C moves only Aho-Corasick scanning and hashing to C helpers.',
			'Goose pure keeps scanning and hashing in Goose.',
			'Both variants share the same B+ tree binary.',
		],
		version: ['The compiler was Goose v2026.5, commit `3fcfb2fd38d8b96d21d7e6baa32c666ce0d60d22`.'],
		limits: [
			'All Goose ports use the default seeds.',
			'The B+ tree stops with an index-out-of-bounds error on one other seed. The cause is not known.',
		],
		articles: [goosePost, bloodPost, rattlePost],
	},
	osprey: {
		slug: 'osprey',
		source: 'benchmarks/substrate/ports/osprey',
		name: 'Osprey',
		ported: [
			'The port is 1,386 lines of Osprey plus a 171-line C bridge.',
			'The bridge owns cells, bytes and the clock. It also provides the 128-bit multiply.',
			'Trie construction and matching run in Osprey. The tree and automaton logic also run in Osprey.',
		],
		version: ['The compiler was Osprey 0.31.1, commit `71781d3a`.'],
		limits: [
			'Seeds are fixed at the reference defaults.',
			'The Aho-Corasick benchmark performs one untimed scan before the timed scans.',
			'The `verify` mode needs fixture files that are not part of this benchmark.',
			'A pure Osprey measurement is not claimed because the C bridge is part of the port.',
		],
		articles: [six],
	},
	'rust-reference': {
		slug: 'rust-reference',
		source: 'benchmarks/substrate/reference/rust',
		name: 'Rust reference',
		ported: [
			'The reference is the Rust implementation from which every port takes its output contract.',
			'It collects overlapping matches into a fresh vector on every scan.',
			'It uses ahash 0.8.12 through the `RandomState` API with fixed seeds.',
			'It uses rustc-hash 2.1.3 through the `Hasher` API.',
			'It uses `std::collections::BTreeMap` for the ordered map.',
		],
		version: [
			'The reference used rustc and cargo 1.99.0.',
			'The build used the release profile with no LTO.',
			'Crate versions are pinned in `Cargo.lock`.',
		],
		limits: [
			'The reference calls the crates the way an application does.',
			'The ports are single tuned programs.',
			'The Linux timings come from one x86-64 machine type and one compiler build for each language.',
			'The Mac session ran on Apple Silicon under heavy load. Its figures must not be compared with Linux.',
			'Compiler, LLVM or libc changes can move the numbers.',
		],
		articles: [six, bloodPost, goosePost],
	},
	strata: {
		slug: 'strata',
		source: 'benchmarks/substrate/ports/strata',
		name: 'Strata',
		ported: [
			'The faithful port is 983 lines. The narrowed fast-hash variant is 1,157 lines.',
			'`main.strata` is the native module that the compiler reads.',
			'The `.st` files are readable text renderings kept for review.',
			'The compiler needs clang for code generation.',
		],
		version: ['The compiler was Strata 0.5.8. No commit is recorded.'],
		limits: [
			'Strata 0.5.8 ships for macOS arm64 only. No Linux measurement exists in the recorded sessions.',
			'Seeds are command-line options. The harness does not forward the seed environment variables to them.',
			'There is no removal-count option.',
			'The port performs one untimed Aho-Corasick scan before the timed scans.',
			'The faithful hash code calls `strata_enter` and `strata_leave` on every function entry and exit.',
		],
		articles: [six],
	},
	v: {
		slug: 'v',
		source: 'benchmarks/substrate/ports/v',
		name: 'V',
		ported: [
			'The pure V port is 1,308 lines across six files.',
			'The ordered map is a B+ tree with the same operations as the Rust reference.',
		],
		version: ['The compiler was V 0.5.2, commit `76042b0c152d387ee9e26f8e42758b5412eb033c`.'],
		limits: [
			'Seeds are fixed at the reference defaults.',
			'There are no seed options or environment variables.',
			'The workload performs one untimed Aho-Corasick scan before the timed scans.',
		],
		articles: [six],
	},
};

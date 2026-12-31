import { postLink } from './posts';

export interface LanguageInfo {
	slug: string;
	name: string;
	/** Main results. Every ratio comes from the published sessions. */
	found: string[];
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
const rattleTimed = postLink('timed');
const dewdropPost = postLink('dewdrop');

export const LANGUAGE_ORDER = [
	'blood',
	'cleverlang',
	'dewdrop',
	'goose',
	'osprey',
	'rattle',
	'rust-reference',
	'strata',
	'v',
] as const;

export const LANGUAGES: Record<(typeof LANGUAGE_ORDER)[number], LanguageInfo> = {
	blood: {
		slug: 'blood',
		found: [
			'The outputs match Rust on the default seeds and on two other seed sets.',
			'Over eight Linux sessions with the default seeds, Blood took 0.19 to 1.19 times as long as Rust.',
			'It builds the matcher about 20 times faster than Goose and scans about twice as fast.',
			'Blood proves nothing about a function. It checks `requires` and `ensures` while the program runs.',
		],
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
		articles: [bloodPost, rattleTimed, dewdropPost],
	},
	cleverlang: {
		slug: 'cleverlang',
		found: [
			'With overflow and bounds checks on, the `-O3` build beats our Rust reference on seven of the eight Linux workloads.',
			'The matcher build is the exception, at 1.47 and 1.48 times the Rust time.',
			'On the loaded Mac, the same port is slower than Rust on six of the eight workloads.',
			'Its proof report names what each proof assumes. We gave it a false contract for a host function, and it named that contract beside the verdict.',
		],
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
	dewdrop: {
		slug: 'dewdrop',
		found: [
			'The outputs match Rust on the default seeds and on two other seed sets. The raw files record every run.',
			'Dewdrop took 0.18 to 1.75 times as long as Rust. It took longer on seven of the eight workloads.',
			'The ordered walk is the exception. It took about as long as in Blood, and half as long as in Rattle.',
			'The port builds in about 30 ms, without LLVM, a linker or a C library.',
			'Dewdrop 0.8.0 also compiles Rust. It refused our Rust reference. Parts of the reference built without an error and printed wrong results.',
		],
		source: 'benchmarks/substrate/ports/dewdrop',
		name: 'Dewdrop',
		ported: [
			'The port is 1,554 lines in six files of Dew, the own language of Dewdrop. It uses only the Dewdrop standard library.',
			'It has no foreign code, no `unsafe` block and no proof statement.',
			'It follows the algorithms of our Blood port, with a B+ tree of fanout 64 as the ordered map.',
			'A coding agent wrote and tuned it in about 15 minutes. We then froze it and replayed 37,349 new rows. No row failed.',
		],
		version: [
			'The compiler was Dewdrop 0.8.0, commit `f3488c99088d0a06550117cc831f30ed58cc9069`, from the release archive.',
			'The project published it on 29 December 2026.',
		],
		limits: [
			'The port proves nothing about itself. Dewdrop can prove statements, and we wrote none.',
			'The program uses AVX2 and BMI2 instructions, which is the default of the compiler. We compiled the Rust reference for the x86-64 baseline.',
			'We timed Dew only, not the Rust, Zig, C99, Lean 4 and K1 front ends.',
			'The port reuses one match buffer across the ten timed scans. Rust allocates a fresh vector for each scan.',
			'The port reads the four optional seed variables.',
		],
		articles: [dewdropPost],
	},
	goose: {
		slug: 'goose',
		found: [
			'The outputs match Rust on the default seeds and on two other seed sets. The raw files record every run.',
			'Our B+ tree crashed or gave a wrong result on most other seeds until 29 December 2026. We repaired it and timed it again.',
			'With C helpers, hashing takes less time than Rust on Linux: 0.77 to 0.85 times for aHash and 0.64 to 0.68 times for FxHash.',
			'Pure Goose hashes and scans at 1.7 to 2.0 times the Rust time on Linux.',
			'The repaired B+ tree takes 0.75 to 0.90 times the Rust time for insert, get and remove, and 0.25 to 0.28 times for the ordered walk.',
			'The matcher build is slow, at more than 20 times the Rust time on Linux.',
		],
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
			'The B+ tree had a defect until 29 December 2026. Older sessions timed that code, so their map cells stay benched.',
			'The ports read the four optional seed variables since that date.',
			'Both ports do one untimed Aho-Corasick scan before the timed scans.',
		],
		articles: [goosePost, bloodPost, rattlePost],
	},
	osprey: {
		slug: 'osprey',
		found: [
			'The outputs match Rust on the default seeds. We have not run other seeds.',
			'Osprey takes longer than Rust on seven of the eight workloads in Linux session 1 and on all eight in session 2. Its ordered walk moved from 0.80 to 1.05 times.',
			'Hashing is its slowest group on Linux, at 5.0 to 5.4 times the Rust time.',
		],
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
			'We have not run the `verify` mode with the published test vectors.',
			'A pure Osprey measurement is not claimed because the C bridge is part of the port.',
		],
		articles: [six],
	},
	rattle: {
		slug: 'rattle',
		found: [
			'The outputs match Rust on the default seeds and on two other seed sets. The raw files record every run.',
			'With proofs, Rattle took 0.35 to 1.38 times as long as Rust over four Linux sessions with the default seeds. It took less time on seven of the eight workloads.',
			'With and without proofs, the ratios differ by at most 0.03. The instruction listings of the port match, once the addresses of data are masked.',
			'The proofs cost build time. The port builds in about 0.8 seconds without them, and in 8 to 13 seconds with them.',
		],
		source: 'benchmarks/substrate/ports/rattle',
		name: 'Rattle',
		ported: [
			'The port is 1,504 lines in five files. It uses only the Rattle standard library.',
			'It has no foreign code, no `unsafe` block, no contract and no axiom.',
			'It follows the algorithms of our Blood port, with a B+ tree of fanout 64 as the ordered map.',
			'A coding agent wrote it in 11.7 minutes. We then checked it with vectors and seeds that the agent had not seen.',
		],
		version: [
			'The compiler was Rattle at commit `3237c149`, built from source.',
			'That build took 1 hour and 56 minutes on 20 threads.',
		],
		limits: [
			'The proofs cover memory safety only. They do not prove that a result is right.',
			'Rattle runs on x86-64 Linux only.',
			'The port reuses one match buffer across the ten timed scans. Rust allocates a fresh vector for each scan.',
			'The port reads the four optional seed variables.',
		],
		articles: [rattleTimed, rattlePost, dewdropPost],
	},
	'rust-reference': {
		slug: 'rust-reference',
		found: [
			'Every port must produce the same three checksums as this program.',
			'The program calls its crates the way an application does. That is why a tuned port can take less time.',
			'A Rust version that is tuned like the ports does not exist yet.',
		],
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
		articles: [six, bloodPost, rattleTimed, dewdropPost, goosePost],
	},
	strata: {
		slug: 'strata',
		found: [
			'The outputs match Rust on the default seeds and on other seeds.',
			'The direct port of the hashes takes 86 to 89 times as long as Rust, because Strata 0.5.8 does bookkeeping on every function call.',
			'One function for each hash cuts that to 11 to 13 times.',
			'All Strata figures come from one session on a loaded Mac. Do not compare them with the Linux figures.',
		],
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
			'Seeds are command-line options. The harness can set three of them. No recorded session used that.',
			'There is no removal-count option.',
			'The port performs one untimed Aho-Corasick scan before the timed scans.',
			'The faithful hash code calls `strata_enter` and `strata_leave` on every function entry and exit.',
		],
		articles: [six],
	},
	v: {
		slug: 'v',
		found: [
			'The outputs match Rust on the default seeds. We have not run other seeds.',
			'On Linux, V scans slightly faster than Rust, at 0.93 and 0.94 times the Rust time.',
			'Its ordered walk is faster too, at 0.79 times. The other six workloads take 1.4 to 4.1 times as long.',
		],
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

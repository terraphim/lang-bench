import type { PostId } from './posts';

export interface Correction {
	/** Anchor on the corrections page. Do not change it after publication. */
	id: string;
	/** ISO date of the correction. */
	date: string;
	post: PostId;
	/** Other posts that show figures which this correction limits. */
	alsoIn?: readonly PostId[];
	/** One sentence for the notice at the top of each affected post. */
	notice: string;
	said: string;
	actual: string;
	changed: string;
}

/** Every correction, newest first. */
export const CORRECTIONS: readonly Correction[] = [
	{
		id: 'blood-goose-range',
		date: '2026-12-30',
		post: 'blood',
		notice: 'The summary range for Goose is too narrow. Its cells run from 0.30x to 22.69x of Rust.',
		said: 'Measured here: 0.66x to 21.7x of Rust across these eight cells.',
		actual:
			'Goose took 0.30x on the ordered walk in both sessions, and 22.69x on the matcher build in session 2. The results table in the same post shows both values. The ordered walk is a time of the old Goose B+ tree, which another correction on this page describes.',
		changed: 'A notice at the top of the post names the error. The text of the post is not changed.',
	},
	{
		id: 'six-languages-mac-load',
		date: '2026-12-30',
		post: 'six',
		notice: 'The load of the published Mac session was between 32.0 and 44.9, not between 11 and 39.',
		said: 'This was a working developer machine with a load average between 11 and 39.',
		actual:
			'The one Mac session that we published recorded a load between 32.0 and 44.9. Some ranges in the Mac table of the post are wider than this session. They include runs that we have not published, so a reader cannot check them.',
		changed: 'A notice at the top of the post names the error. The text of the post is not changed.',
	},
	{
		id: 'subrosa-open-workspace',
		date: '2026-12-29',
		post: 'subrosa',
		notice: 'The first version gave figures from a private workspace. Figures from an open one replace them.',
		said: 'We use this pattern in a private Rust workspace with 156 tests. Subrosa could reuse only 66 of them. In a scratch copy we replaced the clock with a process ID and a counter, and that number rose to 112.',
		actual:
			'We have no reason to think that these figures are wrong. But no reader could check them, and most of our Rust code is open. We measured terraphim-core instead: 692 test cases, 588 reused, and 647 reused in a copy where one crate has a fixed time.',
		changed:
			'The post now has the figures of terraphim-core. We removed two sentences about the private workspace. The scripts and the runs are in the repository. The timings do not change.',
	},
	{
		id: 'rattle-compiler-built',
		date: '2026-12-28',
		post: 'blood',
		alsoIn: ['rattle'],
		notice: 'We have built the Rattle compiler and timed a Rattle port since this post.',
		said: 'Rattle: not built and not benchmarked. Its documented Bazel bootstrap takes 4 to 6 hours.',
		actual:
			'That was so when we published. We built the compiler on 25 December 2026, in 1 hour and 56 minutes on a machine with 20 threads. The long bootstrap was a poor reason to leave Rattle out. Since 28 December 2026 we also have a Rattle port of the four workloads, and its timings. The post "Rattle, timed" has them.',
		changed: 'A notice at the top of both posts gives the new state. The text of the posts is not changed.',
	},
	{
		id: 'six-languages-ordered-walk',
		date: '2026-12-28',
		post: 'six',
		notice: 'The range for Cleverlang leaves out its ordered walk, at 0.19x and 0.21x.',
		said: 'Apart from the matcher build, Cleverlang runs at 0.81x to 0.99x of our Rust reference on every timed workload.',
		actual:
			'The range leaves out the ordered walk. Cleverlang ran it at 0.19x in session 1 and 0.21x in session 2. The table in the same post shows both values.',
		changed: 'A notice at the top of the post names the error. The text of the post is not changed.',
	},
	{
		id: 'blood-every-cell',
		date: '2026-12-28',
		post: 'blood',
		notice: 'Cleverlang does not hold every cell at or below 1.11x. Its matcher build is at 1.47x and 1.48x.',
		said: 'Blood is the second port, after Cleverlang, to hold every cell at or below 1.11x of Rust.',
		actual:
			'Blood is the only port that does so in our Linux sessions. The matcher build of Cleverlang took 1.47x in session 1 and 1.48x in session 2.',
		changed: 'A notice at the top of the post names the error. The text of the post is not changed.',
	},
	{
		id: 'goose-corpus-count',
		date: '2026-12-28',
		post: 'goose',
		notice: 'The matcher passes 315 cases of the crate, not 340. The other 25 checks are our own.',
		said: '`libs/ahocorasick`: `aho-corasick` 1.1.3 semantics, 340/340 corpus cases.',
		actual:
			'The test does report 340 passes. Of these, 315 are cases from the test tables of the crate, and 25 are checks that we wrote. The tables hold 457 cases. The test skips the other 142, because they need anchored search and the port has none.',
		changed:
			'A notice at the top of the post names the error, and this site shows 315. The text of the post is not changed.',
	},
	{
		id: 'goose-b-tree-other-seed',
		date: '2026-12-26',
		post: 'goose',
		alsoIn: ['six', 'blood', 'rattle'],
		notice:
			'The Goose B+ tree had a defect when we timed it. The map timings here use that old code, on the default seeds. We repaired it on 29 December 2026.',
		said: 'All three Goose libraries are bit-exact with the Rust originals.',
		actual:
			'The B+ tree library, `libs/bbtree`, is not bit-exact on every input. It matches Rust on the default seed. With one other seed it stops with an index-out-of-bounds error where `std::BTreeMap` completes. We have not found the cause. It may be in our library or in the generated C. Added on 28 December 2026: we have now tried four other seeds. It stops on three of them. On the fourth it prints a wrong output and exits with 0. Added on 29 December 2026: the defect was in our library, not in the generated C. A merge of two inner nodes wrote the child links to the wrong slots. The repaired tree matches Rust on 128 combinations of seeds and removal counts. The Reproduce page has the commands.',
		changed:
			'The post carries the correction. Sessions that timed the old tree show it as benched, without a timing, in the tables, the charts and the data file. New sessions time the repaired tree. The posts keep the timings that we published, for the default seeds only, below a notice.',
	},
	{
		id: 'six-languages-default-seeds',
		date: '2026-12-26',
		post: 'six',
		notice: 'The outputs match Rust on the default seeds. The first version said that they always match.',
		said: 'Every port computes exactly what the Rust crates compute.',
		actual:
			'That holds for the default seeds. They were the only seeds that we had run for Goose, V and Osprey. The Goose B+ tree fails on one other seed.',
		changed:
			'The post carries the correction. The timings in the post use the default seeds, where the outputs match, and do not change.',
	},
];

/** Corrections that a reader of this post must see, newest first. */
export const correctionsForPost = (id: PostId): Correction[] =>
	CORRECTIONS.filter((item) => item.post === id || item.alsoIn?.includes(id));

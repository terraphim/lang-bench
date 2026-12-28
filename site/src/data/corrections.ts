import type { PostId } from './posts';

export interface Correction {
	/** Anchor on the corrections page. Do not change it after publication. */
	id: string;
	/** ISO date of the correction. */
	date: string;
	post: PostId;
	said: string;
	actual: string;
	changed: string;
}

/** Every correction, newest first. */
export const CORRECTIONS: readonly Correction[] = [
	{
		id: 'goose-b-tree-other-seed',
		date: '2026-12-26',
		post: 'goose',
		said: 'All three Goose libraries are bit-exact with the Rust originals.',
		actual:
			'The B+ tree library, `libs/bbtree`, is not bit-exact on every input. It matches Rust on the default seed. With one other seed it stops with an index-out-of-bounds error where `std::BTreeMap` completes. We have not found the cause. It may be in our library or in the generated C.',
		changed:
			'The post carries the correction. This site shows the Goose B+ tree as benched and leaves out its timings. The timings in the post use the default seed and do not change.',
	},
	{
		id: 'six-languages-default-seeds',
		date: '2026-12-26',
		post: 'six',
		said: 'Every port computes exactly what the Rust crates compute.',
		actual:
			'That holds for the default seeds. They were the only seeds that we had run for Goose, V and Osprey. The Goose B+ tree fails on one other seed.',
		changed:
			'The post carries the correction. The timings in the post use the default seeds, where the outputs match, and do not change.',
	},
];

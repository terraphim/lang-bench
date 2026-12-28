export interface Post {
	id: string;
	title: string;
	url: string;
	/** ISO date of publication. */
	date: string;
	summary: string;
}

const post = (slug: string) => `https://metacortex.engineer/post/${slug}/`;

/** Every post of the series, newest first. No other file repeats a title, URL or date. */
export const POSTS = [
	{
		id: 'subrosa',
		title: 'Subrosa against mbx and Cargo',
		url: post('subrosa-vs-mbx-vs-cargo'),
		date: '2026-12-28',
		summary: 'Whether a Rust build tool can safely skip tests that it has already run.',
	},
	{
		id: 'blood',
		title: 'Blood against Goose and Rattle',
		url: post('blood-vs-goose-rattle'),
		date: '2026-12-23',
		summary:
			'The benchmark ported to pure Blood, a language with runtime contracts and no proofs. Rattle is compared on design only.',
	},
	{
		id: 'rattle',
		title: 'Rattle against Goose',
		url: post('rattle-vs-goose-proofs-that-reach-the-bytes'),
		date: '2026-12-18',
		summary:
			'One language makes the safe default cheap. The other makes a proof reach the executable. We tested the proof checker of Rattle, not Rattle itself.',
	},
	{
		id: 'six',
		title: 'Six languages, one bit-exact benchmark',
		url: post('six-languages-one-bit-exact-benchmark'),
		date: '2026-12-04',
		summary:
			'Cleverlang, Goose, Osprey, Strata and V run the same workload as Rust, and the harness checks every output.',
	},
	{
		id: 'goose',
		title: 'Bit-exact Rust-to-Goose ports',
		url: post('goose-substrate-packages-bitexact-rust-port'),
		date: '2026-10-29',
		summary:
			'Three Rust libraries ported to Goose and checked against the real crates. One of the three has a later correction.',
	},
] as const satisfies readonly Post[];

export type PostId = (typeof POSTS)[number]['id'];

export function postById(id: PostId): Post {
	return POSTS.find((item) => item.id === id)!;
}

/** A post as a link. */
export function postLink(id: PostId): { label: string; url: string } {
	const { title, url } = postById(id);
	return { label: title, url };
}

const dateFormat = new Intl.DateTimeFormat('en-GB', {
	day: 'numeric',
	month: 'short',
	year: 'numeric',
	timeZone: 'UTC',
});

/** "2026-12-04" becomes "4 Dec 2026". */
export const displayDate = (iso: string) => dateFormat.format(new Date(`${iso}T00:00:00Z`));

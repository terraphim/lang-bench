export interface Post {
	id: string;
	/** Short title for lists. The page itself shows the full title of the article. */
	title: string;
	subtitle: string;
	/** Path on this site. */
	url: string;
	/** ISO date of publication. */
	date: string;
	/** The main result, in one or two sentences. */
	finding: string;
	summary: string;
}

/** The text of a post is in src/content/docs/posts/<slug>.md. */
const postUrl = (slug: string) => `/posts/${slug}/`;

/** Every post of the series, newest first. No other file repeats a short title, URL or date. */
export const POSTS = [
	{
		id: 'dewdrop',
		title: 'Dewdrop, timed',
		subtitle:
			'Dewdrop compiles six languages without LLVM. We ported the four workloads to its own language, Dew, and timed them beside Rust, Blood and Rattle. Then we gave our Rust reference to its Rust front end.',
		url: postUrl('dewdrop-timed'),
		date: '2026-12-31',
		finding:
			'Dew code takes 0.18 to 1.75 times as long as our Rust reference, and longer on seven of eight workloads. The port builds in about 30 ms. The Rust front end built parts of our reference without an error, and they gave wrong results.',
		summary: 'The four workloads in Dew on three seed sets, and our Rust reference through Dewdrop.',
	},
	{
		id: 'specs',
		title: '747 requirements for three search tools',
		subtitle:
			'Coding agents wrote specifications of ripgrep, fff-search and terraphim-grep. We asked the real programs and three formal tools whether the text is true, and then gave new rows to the ports.',
		url: postUrl('747-requirements-33-wrong'),
		date: '2026-12-30',
		finding:
			'33 of 747 requirements were wrong, although every document had passed its format check. In 7 of the 33, the program breaks a sensible rule.',
		summary: 'What a written specification is worth before and after somebody runs it.',
	},
	{
		id: 'bloodrust-carnage',
		title: 'bloodrust against carnage and Cargo',
		subtitle:
			'Two tools promise a faster Rust edit loop. carnage checks fewer crates, and bloodrust changes the build settings of Cargo. We timed both on ripgrep beside plain Cargo, and looked for what the speed costs.',
		url: postUrl('bloodrust-vs-carnage'),
		date: '2026-12-30',
		finding:
			'After a body edit, carnage checked ripgrep in 493 ms against 884 ms for Cargo. The dev settings of bloodrust cut the warm build from 2,060 ms to 1,697 ms.',
		summary: 'A faster check or a faster build: which tool helps with which part of the Rust loop.',
	},
	{
		id: 'timed',
		title: 'Rattle, timed',
		subtitle:
			'We left Rattle out of our December benchmark, because its compiler takes hours to build. That was a poor reason. We built it, ported the four workloads and timed them beside Rust, Blood and Goose.',
		url: postUrl('rattle-timed'),
		date: '2026-12-29',
		finding:
			'Rattle takes 0.37 to 1.36 times as long as our Rust reference. Its memory safety proofs add about ten seconds to a build. With and without them, the ratios differ by at most 0.03.',
		summary: 'The four workloads in Rattle, with and without proofs, on three seed sets.',
	},
	{
		id: 'ports',
		title: 'Three ports of a search engine',
		subtitle:
			'Coding agents ported the file walker of ripgrep and the fff-search engine from Rust to Goose, Rattle and Blood. Every port passed its checks. Then new inputs found one mistake that all three share.',
		url: postUrl('three-ports-one-shared-mistake'),
		date: '2026-12-29',
		finding:
			'No port fails any of the 664 shared rows. New inputs then showed one wrong condition in all three ports. It changes a few file name scores by 1 to 4 points.',
		summary: 'What the checks caught, what they missed, and what the coding agents did.',
	},
	{
		id: 'subrosa',
		title: 'Subrosa against mbx and Cargo',
		subtitle:
			'Subrosa is a new Rust build tool that remembers which tests passed and does not run them again. We timed it on ripgrep beside mbx and plain Cargo, then tried to make it report a pass for a test that fails.',
		url: postUrl('subrosa-vs-mbx-vs-cargo'),
		date: '2026-12-28',
		finding:
			'A repeat test run of ripgrep took 0.2 s with Subrosa and 3.4 s with Cargo. In one of nine attempts, Subrosa reported a pass for a test that fails.',
		summary: 'Whether a Rust build tool can safely skip tests that it has already run.',
	},
	{
		id: 'blood',
		title: 'Blood against Goose and Rattle',
		subtitle:
			'Anomaly published Blood on 12 December and Anthropic published Rattle on 17 December. We ported our bit-exact benchmark to pure Blood and measured it on a pinned Linux core beside Goose. Rattle stays a design comparison.',
		url: postUrl('blood-vs-goose-rattle'),
		date: '2026-12-23',
		finding:
			'Pure Blood takes 0.21 to 1.11 times as long as our Rust reference over eight workloads. Its contracts are checked while the program runs. They are not proofs.',
		summary:
			'The benchmark ported to pure Blood, a language with runtime contracts and no proofs. Rattle is compared on design only.',
	},
	{
		id: 'rattle',
		title: 'Rattle against Goose',
		subtitle:
			'Anthropic released Rattle, a Rust-like language whose proofs reach the x86 executable. We compared it with Goose, the language we ported our search building blocks to, and probed its proof checker for the holes we have met in other tools.',
		url: postUrl('rattle-vs-goose-proofs-that-reach-the-bytes'),
		date: '2026-12-18',
		finding:
			'The proof checker of Rattle refused every missing proof, false theorem and unlisted axiom in its default mode. Two documented choices still let an unproved claim exit with success.',
		summary:
			'One language makes the safe default cheap. The other makes a proof reach the executable. We tested the proof checker of Rattle, not Rattle itself.',
	},
	{
		id: 'six',
		title: 'Six languages, one bit-exact benchmark',
		subtitle:
			"We re-ran our Goose benchmark with two new verified languages. On the benchmark's default seeds, every port matches the Rust crates bit for bit. Cleverlang, with its checks left on, runs below our Rust baseline on seven of the eight Linux workloads.",
		url: postUrl('six-languages-one-bit-exact-benchmark'),
		date: '2026-12-04',
		finding:
			'Cleverlang, with overflow and bounds checks on, takes less time than our Rust reference on seven of eight Linux workloads. The exception is the matcher build, at about 1.5 times.',
		summary:
			'Cleverlang, Goose, Osprey, Strata and V run the same workload as Rust, and the harness checks every output.',
	},
	{
		id: 'goose',
		title: 'Bit-exact Rust-to-Goose ports',
		subtitle:
			"Three reusable Goose packages for Terraphim's search tools, checked against the real crates: 315 matcher cases, 5,900 map operations and 124 hash vectors.",
		url: postUrl('goose-substrate-packages-bitexact-rust-port'),
		date: '2026-10-29',
		finding:
			'The Goose matcher passes all 315 unanchored cases of the crate, and the hashes match all 124 vectors. The B+ tree passed its 5,900 operations too, then failed on other seeds. We repaired it on 29 December 2026.',
		summary:
			'Three Rust libraries ported to Goose and checked against the real crates. One of the three has a later correction.',
	},
] as const satisfies readonly Post[];

export type PostId = (typeof POSTS)[number]['id'];

export function postById(id: PostId): Post {
	return POSTS.find((item) => item.id === id)!;
}

/** The post that a page of this site shows, if it shows one. */
export function postByPath(path: string): (Post & { id: PostId }) | undefined {
	return POSTS.find((item) => item.url === path);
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

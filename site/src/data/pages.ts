import { LANGUAGES, LANGUAGE_ORDER } from './languages';
import { POSTS } from './posts';

export interface Page {
	label: string;
	path: string;
	description: string;
}

/** Pages of the sidebar, in sidebar order. */
export const SIDEBAR_PAGES: readonly Page[] = [
	{ label: 'Home', path: '/', description: 'What we found, the main charts and the current verdicts.' },
	{
		label: 'Results',
		path: '/results/substrate/',
		description: 'Every published session, with a chart and a table for each.',
	},
	{
		label: 'Search tools',
		path: '/results/search-tools/',
		description: 'Search times of terraphim-grep, which is built on fff-search, and of ripgrep.',
	},
	{
		label: 'Reproduce',
		path: '/reproduce/',
		description: 'The code, the raw data and the commands behind every result.',
	},
	{ label: 'Languages', path: '/languages/', description: 'All languages in alphabetical order.' },
	{
		label: 'The bench',
		path: '/the-bench/',
		description: 'Ports with a wrong output or a crash, and the reason.',
	},
	{
		label: 'Rattle and Goose',
		path: '/compared/rattle/',
		description: 'Rattle and Goose compared on design.',
	},
	{
		label: 'Method',
		path: '/method/',
		description: 'Workloads, output checks, seeds, sessions and ratios.',
	},
	{
		label: 'Architecture',
		path: '/architecture/',
		description: 'Concepts, functions, modules, services and components, with diagrams.',
	},
	{
		label: 'Environment',
		path: '/environment/',
		description: 'The timing host and the compiler versions.',
	},
	{
		label: 'Corrections',
		path: '/corrections/',
		description: 'What we published that was wrong, and what changed.',
	},
	{ label: 'Posts', path: '/posts/', description: 'The series Compilers at Dawn, in full.' },
	{ label: 'Data', path: '/data/', description: 'The published JSON and the raw files.' },
];

/** Every page of the site except the 404 page. */
export const ALL_PAGES: readonly Page[] = [
	...SIDEBAR_PAGES,
	...LANGUAGE_ORDER.map((slug) => ({
		label: LANGUAGES[slug].name,
		path: `/languages/${slug}/`,
		description: 'What we found, the port, its version, verdicts, results, checks and limits.',
	})),
	...POSTS.map((post) => ({ label: post.title, path: post.url, description: post.finding })),
];

/** The same list in the shape that Starlight reads. */
export function sidebar() {
	return SIDEBAR_PAGES.map(({ label, path }) => ({ label, link: path }));
}

/** Acceptance tests on the pages, feeds and endpoints of the built site. */
import { beforeAll, describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { CORRECTIONS, correctionsForPost } from '../src/data/corrections';
import { LANGUAGES } from '../src/data/languages';
import { SIDEBAR_PAGES } from '../src/data/pages';
import { POSTS } from '../src/data/posts';
import { POST_SOURCES } from '../src/data/reproduce';
import { SESSIONS } from '../src/data/sessions';
import { VERDICT_LABELS, WORKLOAD_LABELS, type SiteData } from '../src/data/types';
import { BUILD_TIMEOUT, REPO, SITE, build, htmlFiles, run } from './helpers';

const ORIGIN = 'https://lang-bench.dev';
const dist = join(SITE, 'dist');
const read = (name: string) => readFileSync(join(dist, name), 'utf8');
const page = (path: string) => read(join(path, 'index.html'));
function parseJson(input: string, source: string) {
	try {
		return JSON.parse(input);
	} catch (cause) {
		throw new Error(`Invalid JSON in ${source}`, { cause });
	}
}

const data = () => {
	const file = join(SITE, 'src/generated/substrate.json');
	return parseJson(readFileSync(file, 'utf8'), file) as SiteData;
};

/** Path of every built page except the 404 page, for example "/languages/v/". */
const builtPaths = () =>
	htmlFiles(dist)
		.map((file) => file.slice(dist.length))
		.filter((name) => name !== '/404.html')
		.map((name) => name.replace(/index\.html$/, ''))
		.sort();

const decode = (html: string) =>
	html
		.replaceAll('&lt;', '<')
		.replaceAll('&gt;', '>')
		.replaceAll('&quot;', '"')
		.replaceAll('&#x22;', '"')
		.replaceAll('&#39;', "'")
		.replaceAll('&apos;', "'")
		.replaceAll('&amp;', '&');
/** Visible text of a piece of HTML, with one space between words. */
const text = (html: string) => decode(html.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
/** The main part of a page. Its footer repeats a date and links, so it cannot stand in for the content. */
const main = (html: string) =>
	html.match(/<main\b[\s\S]*<\/main>/)![0].replace(/<footer class="lb-footer"[\s\S]*?<\/footer>/, '');

/** Rows of the version table in ENVIRONMENT.md, without the Markdown code marks. */
const documentVersions = () => {
	const markdown = readFileSync(join(REPO, 'benchmarks/substrate/ENVIRONMENT.md'), 'utf8');
	const table = markdown.split('## Toolchain versions')[1]!.split('\n## ')[0]!;
	return table
		.split('\n')
		.filter((line) => line.startsWith('|'))
		.slice(2)
		.map((line) => line.split('|').slice(1, -1).map((cell) => cell.replaceAll('`', '').trim()));
};

beforeAll(async () => {
	rmSync(dist, { recursive: true, force: true });
	const result = await build(SITE);
	if (result.code !== 0) throw new Error(result.all);
}, BUILD_TIMEOUT);

describe('pages', () => {
	test('every page has one h1, a description and a canonical link on one host', () => {
		for (const path of builtPaths()) {
			const html = page(path);
			expect(`${path} ${html.match(/<h1\b/g)?.length}`).toBe(`${path} 1`);
			expect(html).toMatch(/<meta name="description" content="[^"]{20,}"/);
			const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
			expect(canonical).toBe(`${ORIGIN}${path}`);
			expect(html).toContain('type="application/rss+xml"');
		}
	});

	test('the homepage shows the full crab banner with a description', async () => {
		const { width, height, format } = await sharp(join(dist, 'img/bench-press.webp')).metadata();
		expect([width, height, format]).toEqual([1774, 887, 'webp']);
		const banner = main(page('/')).match(/<img[^>]*src="\/img\/bench-press.webp"[^>]*>/)?.[0];
		expect(banner).toContain('alt="Bench press or be benched. An orange crab');
		expect(banner).toContain('width="1774"');
		expect(banner).toContain('height="887"');
	});

	test('every page names the crab preview for Open Graph and X', async () => {
		const preview = 'img/bench-press-social.jpg';
		const { width, height, format } = await sharp(join(dist, preview)).metadata();
		expect([width, height, format]).toEqual([1200, 630, 'jpeg']);
		for (const path of builtPaths()) {
			const html = page(path);
			expect(html).toContain(`<meta property="og:image" content="${ORIGIN}/${preview}"`);
			expect(html).toContain('<meta property="og:image:type" content="image/jpeg"');
			expect(html).toContain('<meta property="og:image:width" content="1200"');
			expect(html).toContain('<meta property="og:image:height" content="630"');
			expect(html).toContain('<meta property="og:image:alt" content="Bench press or be benched. An orange crab');
			expect(html).toContain('<meta name="twitter:card" content="summary_large_image"');
			expect(html).toContain(`<meta name="twitter:image" content="${ORIGIN}/${preview}"`);
			expect(html).toContain('<meta name="twitter:image:alt" content="Bench press or be benched. An orange crab');
		}
	});

	test('no link or code mark is joined to the word before or after it', () => {
		const joined = builtPaths().flatMap((path) =>
			[...main(page(path)).matchAll(/[\w,.:;]<(?:a|code|strong|time)\b[^>]*>[^<]*|<\/(?:a|code|strong|time)>\w+/g)].map(
				(match) => `${path} ${match[0]}`,
			),
		);
		expect(joined).toEqual([]);
	});

	test('the sidebar holds every section in order', () => {
		const sidebar = page('/').match(/<nav\b[^>]*class="[^"]*sidebar[\s\S]*?<\/nav>/)![0];
		const links = [...sidebar.matchAll(/<a\b[^>]*href="(\/[^"]*)"/g)].map((match) => match[1]!);
		const expected = [
			'/',
			'/results/substrate/',
			'/results/search-tools/',
			'/reproduce/',
			'/languages/',
			'/the-bench/',
			'/compared/rattle/',
			'/method/',
			'/architecture/',
			'/environment/',
			'/corrections/',
			'/posts/',
			'/data/',
		];
		expect(SIDEBAR_PAGES.map((item) => item.path)).toEqual(expected);
		expect(links.filter((href, index) => links.indexOf(href) === index)).toEqual(expected);
	});

	test('the sidebar marks this page, or the section that holds it', () => {
		for (const path of builtPaths()) {
			const sidebar = page(path).match(/<nav\b[^>]*class="[^"]*sidebar[\s\S]*?<\/nav>/)![0];
			const marked = [...sidebar.matchAll(/<a\b[^>]*\baria-current="(\w+)"[^>]*>/g)].map(
				(match) => `${match[0].match(/href="([^"]+)"/)![1]} ${match[1]}`,
			);
			const parent = ['/languages/', '/posts/'].find(
				(item) => path.startsWith(item) && path !== item,
			);
			expect(`${path}: ${marked.join()}`).toBe(
				`${path}: ${parent ? `${parent} true` : `${path} page`}`,
			);
		}
	});

	test('the home table has the name of its session, and names every build that it leaves out', () => {
		const html = main(page('/'));
		const section = html.match(/<h2 id="results">[\s\S]*?<\/section>/)![0];
		const id = section.match(/<table[^>]*data-session="([^"]+)"/)![1];
		const session = data().sessions.find((item) => item.id === id)!;
		expect(text(section.split('</h2>')[0]!)).toBe(session.title);
		const [introduction, table] = section.split('<table') as [string, string];
		const shown = new Set([...table.matchAll(/data-port="([^"]+)"/g)].map((match) => match[1]!));
		const hidden = session.ports.filter((port) => !shown.has(port.id));
		expect(hidden.length).toBeGreaterThan(0);
		for (const port of hidden) expect(text(introduction)).toContain(port.label);
	});

	test('Method defines every verdict, and the pages with verdicts link to it', () => {
		const section = page('/method/').split('<h2 id="verdicts"')[1]!.split('<h2')[0]!;
		for (const label of Object.values(VERDICT_LABELS)) {
			expect(section).toContain(`<strong>${label}</strong>:`);
		}
		for (const path of ['/', '/languages/']) {
			expect(main(page(path))).toContain('href="/method/#verdicts"');
		}
	});

	test('every page with a results table or a chart states the rule about ratios', () => {
		const paths = builtPaths().filter((path) => /\bdata-(session|chart)=/.test(page(path)));
		expect(paths.length).toBeGreaterThan(6);
		for (const path of paths) {
			expect(`${path} ${text(main(page(path)))}`).toMatch(
				/Below 1\.00 the port ran faster than our Rust reference code\. That does not mean (that )?the language beat Rust\./,
			);
		}
	});

	test('the home page and the posts page show every post with its date and result, newest first', () => {
		const dates = POSTS.map((post) => post.date);
		expect(dates as string[]).toEqual([...dates].sort().reverse());
		for (const path of ['/', '/posts/']) {
			const html = main(page(path));
			const shown = [...html.matchAll(/<time datetime="([^"]+)"/g)].map((match) => match[1]!);
			expect(shown).toEqual(dates);
			const list = html.match(/<ul class="lb-entry-list[\s\S]*?<\/ul>/)![0];
			for (const post of POSTS) {
				expect(list).toContain(`href="${post.url}"`);
				expect(text(list)).toContain(post.finding);
			}
		}
	});

	test('the home page lists every language below each verdict that it has', () => {
		const { verdicts } = data();
		const tree = page('/').match(/<ul class="lb-tree">[\s\S]*?<\/section>/)![0];
		const shown = tree
			.split(/<summary\b[^>]*>/)
			.slice(1)
			.flatMap((branch) => {
				const label = text(branch.split('</summary>')[0]!);
				const rows = branch.matchAll(
					/<a href="\/languages\/([^/]+)\/">[^<]*<\/a>\s*<span>([^<]*)</g,
				);
				return [...rows].map(([, slug, workloads]) => `${label}: ${slug}: ${workloads}`);
			});
		const slugs = [...new Set(verdicts.map((item) => item.language))];
		const expected = Object.entries(VERDICT_LABELS).flatMap(([state, label]) =>
			slugs.flatMap((slug) => {
				const all = verdicts.filter((item) => item.language === slug);
				const own = all.filter((item) => item.verdict === state);
				if (own.length === 0) return [];
				const names = own.map((item) => WORKLOAD_LABELS[item.workload]).join(', ');
				return [`${label}: ${slug}: ${own.length === all.length ? 'Every workload' : names}`];
			}),
		);
		expect(expected.length).toBeGreaterThan(0);
		expect(shown.sort()).toEqual(expected.sort());
	});

	test('the bench card on the home page names every benched port', () => {
		const card = text(page('/').match(/<a class="lb-bench-card"[\s\S]*?<\/a>/)![0]);
		const benched = data().verdicts.filter((item) => item.verdict === 'benched');
		for (const item of benched) {
			expect(card).toContain(LANGUAGES[item.language as keyof typeof LANGUAGES].name);
			expect(card).toContain(WORKLOAD_LABELS[item.workload].toLowerCase());
		}
		expect(card.startsWith('On the bench')).toBe(benched.length > 0);
	});

	test('every page ends with the newest result and a link to its own Markdown version', () => {
		const newest = [
			...POSTS.map((post) => post.date as string),
			SESSIONS['interleave-goose-session1']!.recorded!,
		].sort().at(-1)!;
		expect(newest >= '2026-12-30').toBe(true);
		const footer = (html: string) => html.match(/<footer class="lb-footer"[\s\S]*?<\/footer>/)![0];
		for (const path of builtPaths()) {
			const html = footer(page(path));
			expect(html).toContain(`<time datetime="${newest}"`);
			expect(html).toContain('href="/rss.xml"');
			expect(html).toContain(`href="${path}index.md"`);
			expect(existsSync(join(dist, path, 'index.md'))).toBe(true);
		}
		expect(footer(read('404.html'))).not.toContain('index.md');
	});

	test('only the two main views have the switch, and each marks itself', () => {
		for (const path of builtPaths()) {
			const nav = page(path).match(/<nav class="lb-views"[\s\S]*?<\/nav>/)?.[0] ?? '';
			const marked = [...nav.matchAll(/<a href="([^"]+)" aria-current="page"/g)].map(
				(match) => match[1]!,
			);
			const isView = ['/', '/results/substrate/'].includes(path);
			expect(`${path}: ${marked.join()}`).toBe(`${path}: ${isView ? path : ''}`);
			expect(nav.length > 0).toBe(isView);
		}
	});

	test('the corrections page shows every correction, newest first', () => {
		const html = main(page('/corrections/'));
		const dates = CORRECTIONS.map((item) => item.date);
		expect(dates).toEqual([...dates].sort().reverse());
		expect(CORRECTIONS.length).toBeGreaterThanOrEqual(2);
		const shown = text(html);
		for (const item of CORRECTIONS) {
			expect(html).toContain(`id="${item.id}"`);
			for (const part of [item.said, item.actual, item.changed]) {
				expect(shown).toContain(part.replaceAll('`', ''));
			}
		}
	});

	test('the corrections of 30 December 2026 give the ranges of the raw runs', () => {
		const runs = (id: string) => {
			const file = join(REPO, `benchmarks/substrate/results/raw/${id}.json`);
			return parseJson(readFileSync(file, 'utf8'), file) as Record<string, string | number>[];
		};
		const middle = (values: number[]) => values.toSorted((a, b) => a - b)[values.length >> 1]!;
		const ratios = ['interleave-blood-session1', 'interleave-blood-session2'].flatMap((id) => {
			const rows = runs(id);
			const times = (lang: string, key: string) =>
				rows.filter((row) => row.lang === lang).map((row) => Number(row[key]));
			const keys = Object.keys(rows.find((row) => row.lang === 'Rust')!).filter((key) => key.endsWith('_ns'));
			expect(keys.length).toBe(8);
			return ['Goose', 'Goose-pure'].flatMap((lang) =>
				keys.map((key) => {
					expect(times(lang, key).length % 2).toBe(1);
					return middle(times(lang, key)) / middle(times('Rust', key));
				}),
			);
		});
		const notice = (id: string) => CORRECTIONS.find((item) => item.id === id)!.notice;
		expect(notice('blood-goose-range')).toContain(
			`from ${Math.min(...ratios).toFixed(2)}x to ${Math.max(...ratios).toFixed(2)}x`,
		);
		const loads = runs('interleave-macos-loaded').map((row) => Number(row.load1));
		expect(notice('six-languages-mac-load')).toContain(
			`between ${Math.min(...loads).toFixed(1)} and ${Math.max(...loads).toFixed(1)},`,
		);
	});

	test('the search tools page gives the times of the Goose port that compiles at each start', () => {
		const medians = ['one-core', 'two-cores'].flatMap((id) => {
			const file = join(REPO, `benchmarks/search-ports/results/speed-${id}.json`);
			const { summary } = parseJson(readFileSync(file, 'utf8'), file) as {
				summary: Record<string, { median_ms: number }>;
			};
			return Object.entries(summary)
				.filter(([name]) => name.endsWith('| Goose, compiled on each run'))
				.map(([, value]) => value.median_ms);
		});
		expect(medians.length).toBe(18);
		expect(text(main(page('/results/search-tools/')))).toContain(
			`Its medians are ${Math.min(...medians).toFixed(0)} to ${Math.max(...medians).toFixed(0)} ms`,
		);
	});

	test('the search tools page names the three tools and shows the medians of the raw runs', () => {
		const html = main(page('/results/search-tools/'));
		for (const tool of ['fff-search 0.11.0', 'ripgrep 14.1.0', 'terraphim-grep 3.1.3']) {
			expect(text(html)).toContain(tool);
		}
		expect(main(page('/'))).toContain('href="/results/search-tools/"');
		const programs = ['Rust', 'Goose, compiled ahead', 'ripgrep'];
		const parts = html.split('data-search-session="').slice(1);
		const ids = parts.map((part) => part.slice(0, part.indexOf('"')));
		expect(ids).toEqual(['one-core', 'two-cores']);
		for (const [index, part] of parts.entries()) {
			const file = join(REPO, `benchmarks/search-ports/results/speed-${ids[index]}.json`);
			const raw = parseJson(readFileSync(file, 'utf8'), file) as {
				rows: { program: string; tree: string; query: string; ns: number }[];
				summary: Record<string, { median_ms: number }>;
				load_start: number[];
				load_end: number[];
			};
			expect(text(html)).toContain(
				`${raw.load_start[0]!.toFixed(1)} at the start and ${raw.load_end[0]!.toFixed(1)} at the end`,
			);
			const table = part.match(/<table[\s\S]*?<\/table>/)![0];
			const [header, ...rows] = [...table.matchAll(/<tr\b[\s\S]*?<\/tr>/g)].map(([row]) =>
				[...row.matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g)].map((cell) => text(cell[1]!)),
			);
			expect(header).toEqual([
				'Folder and query',
				'terraphim-grep',
				'Goose port',
				'ripgrep',
			]);
			const shorter: string[] = [];
			for (const [name, ...cells] of rows) {
				const [, tree, kind, word] = name!.match(/^(Small|Large), (content|file names): (\w+)$/)!;
				const query = kind === 'content' ? word! : `--files ${word}`;
				const medians = programs.map((program) => {
					const times = raw.rows
						.filter(
							(run) =>
								run.program === program && run.tree === tree!.toLowerCase() && run.query === query,
						)
						.map((run) => run.ns / 1e6)
						.sort((a, b) => a - b);
					expect(times.length).toBe(31);
					const recorded = raw.summary[`${tree!.toLowerCase()} | ${query} | ${program}`]!.median_ms;
					expect(Math.abs(times[15]! - recorded)).toBeLessThan(0.001);
					return times[15]!;
				});
				expect([name, ...cells]).toEqual([name, ...medians.map((ms) => ms.toFixed(1))]);
				if (medians[0]! < medians[2]!) shorter.push(name!);
			}
			expect(rows.map(([name]) => name!)).toEqual([
				'Small, content: error',
				'Small, content: fn',
				'Small, content: needle',
				'Small, file names: error',
				'Small, file names: needle',
				'Large, content: allocator',
				'Large, content: error',
				'Large, content: fn',
				'Large, file names: parser',
			]);
			// The first paragraph of the page names the cases where terraphim-grep took less time.
			expect(shorter.sort()).toEqual(['Large, content: error', 'Large, content: fn']);
		}
		// The README of the benchmark records the sizes of the two folders.
		const readme = readFileSync(join(REPO, 'benchmarks/search-ports/README.md'), 'utf8');
		for (const [inReadme, onPage] of [
			[/^- \*\*small:.*$/m, /Small folder:[\s\S]*?MB/],
			[/^- \*\*large:.*$/m, /Large folder:[\s\S]*?MB/],
		] as const) {
			const recorded = readme.match(inReadme)![0];
			const shown = text(html).match(onPage)![0];
			expect(shown.match(/[\d,]+(?= (?:generated )?files)/)![0]).toBe(
				recorded.match(/[\d,]+(?= files)/)![0],
			);
			expect(shown.match(/[\d.]+ MB/)![0]).toBe(recorded.match(/[\d.]+ MB/)![0]);
		}
	});

	test('the Rattle design page shows no speed, and links to the timings', () => {
		const shown = text(main(page('/compared/rattle/')));
		expect(shown).toContain('This page compares the design only.');
		expect(main(page('/compared/rattle/'))).toContain('href="/languages/rattle/"');
		expect(shown).not.toMatch(/\d+(\.\d+)?x\b/);
		expect(shown).not.toMatch(/\d\s?(ns|µs|ms|seconds|minutes|hours)\b/);
		expect(shown).not.toMatch(/\b(fast|faster|slow|slower)\b/i);
	});
});

describe('posts', () => {
	const count = (pattern: RegExp, from: string) => [...from.matchAll(pattern)].length;

	test('every post has its own page with the whole article', () => {
		expect(builtPaths().filter((path) => /^\/posts\/./.test(path))).toEqual(
			POSTS.map((post) => post.url as string).sort(),
		);
		for (const article of POSTS) {
			const html = main(page(article.url));
			const file = `src/content/docs${article.url.slice(0, -1)}.md`;
			const source = readFileSync(join(SITE, file), 'utf8');
			expect(text(html).split(' ').length).toBeGreaterThan(1000);
			expect(count(/<h2\b/g, html)).toBe(count(/^## /gm, source));
			expect(count(/<table\b/g, html)).toBe(count(/^\|(?:[ :]*-+[ :]*\|)+$/gm, source));
			expect(html).toContain(`<time datetime="${article.date}"`);
			expect(text(html)).toContain(article.subtitle);
		}
	});

	test('a component table marks its columns of figures and their headings, and no text', () => {
		const marks = (path: string, index: number) => {
			const table = [...main(page(path)).matchAll(/<table[\s\S]*?<\/table>/g)][index]![0];
			return [...table.matchAll(/<tr\b[\s\S]*?<\/tr>/g)].map(([row]) =>
				[...row.matchAll(/<t[hd]\b([^>]*)>/g)].map((cell) => cell[1]!.includes('lb-figures')),
			);
		};
		for (const index of [1, 2]) {
			const rows = marks('/results/search-tools/', index);
			expect(rows.length).toBe(10);
			for (const row of rows) expect(row).toEqual([false, true, true, true]);
		}
		for (const path of ['/environment/', '/compared/rattle/', '/data/', '/reproduce/']) {
			expect(marks(path, 0).flat()).not.toContain(true);
		}
	});

	test('the heading of a port keeps the name of its build on one line', () => {
		const html = main(page('/results/substrate/'));
		for (const build of ['-O2', '-O3', 'pure', 'with C', 'without proofs', 'inlined']) {
			expect(html).toContain(`<span class="lb-build">${build}</span>`);
		}
	});

	test('a results table prints a ratio in bold exactly when it is below 1.00', () => {
		let bold = 0;
		let plain = 0;
		for (const path of ['/', '/results/substrate/', '/languages/goose/']) {
			for (const [, cell] of main(page(path)).matchAll(/<td data-port="[^"]*">([\s\S]*?)<\/td>/g)) {
				const ratio = Number(cell!.replace(/<[^>]*>/g, '').trim());
				expect(ratio).toBeGreaterThan(0);
				expect(/^\s*<b>[\d.]+<\/b>\s*$/.test(cell!)).toBe(ratio < 1);
				if (ratio < 1) bold += 1;
				else plain += 1;
			}
		}
		expect(bold).toBeGreaterThan(0);
		expect(plain).toBeGreaterThan(0);
	});

	test('a results table leaves a gap before the first row of each workload', () => {
		const tables = [
			...main(page('/results/substrate/')).matchAll(
				/<table class="lb-results-table"[\s\S]*?<\/table>/g,
			),
		];
		expect(tables.length).toBeGreaterThan(0);
		for (const [table] of tables) {
			const groups = [...table.matchAll(/<tr\b([^>]*\blb-group\b[^>]*)>/g)].map(
				(row) => row[1]!.match(/data-metric="([^"]*)"/)?.[1],
			);
			expect(groups).toEqual(['ahash_ns', 'bt_insert_ns']);
		}
	});

	test('a column of a post table is marked as figures only when every cell is one', () => {
		const cells = POSTS.flatMap((post) =>
			[...main(page(post.url)).matchAll(/<td(?: class="([^"]*)")?>([\s\S]*?)<\/td>/g)].map(
				(cell) => ({ kind: cell[1] ?? '', shown: text(cell[2]!).replace(/\s+/g, ' ').trim() }),
			),
		);
		const kinds = (shown: string) => [
			...new Set(cells.filter((cell) => cell.shown === shown).map((cell) => cell.kind)),
		];
		expect(kinds('1.36 / 1.36')).toEqual(['lb-figures']);
		expect(kinds('13.18 s')).toEqual(['lb-figures']);
		expect(kinds('1.83 / 1.82 (packed 0.94 / 0.93)')).toEqual(['lb-figures lb-note']);
		const figures = cells.filter((cell) => cell.kind.includes('lb-figures'));
		expect(figures.length).toBeGreaterThan(100);
		expect(figures.filter((cell) => cell.shown && !/^[~<>+-]?\d/.test(cell.shown))).toEqual([]);
	});

	test('a notice above the text names every correction that affects the post', () => {
		const affected = POSTS.filter((post) => correctionsForPost(post.id).length > 0);
		expect(affected.map((post) => post.id as string)).toEqual(['subrosa', 'blood', 'rattle', 'six', 'goose']);
		for (const post of POSTS) {
			const introduction = main(page(post.url)).split('<h2')[0]!;
			const linked = [...introduction.matchAll(/href="\/corrections\/#([^"]+)"/g)].map((match) => match[1]!);
			const expected = correctionsForPost(post.id);
			expect({ post: post.id, linked }).toEqual({
				post: post.id,
				linked: expected.map((item) => item.id),
			});
			for (const item of expected) expect(text(introduction)).toContain(item.notice);
		}
	});

	test('no file of the site sends a reader to the blog', () => {
		const files = readdirSync(dist, { recursive: true, encoding: 'utf8' }).filter((name) =>
			/\.(html|txt|xml|json)$/.test(name),
		);
		expect(files.length).toBeGreaterThan(20);
		expect(files.filter((name) => read(name).includes('metacortex.engineer'))).toEqual([]);
	});

	test('every image of a page is in the build and has a text alternative', () => {
		const checked: string[] = [];
		for (const path of builtPaths()) {
			for (const [tag] of main(page(path)).matchAll(/<img\b[^>]*>/g)) {
				const source = tag.match(/\bsrc="(\/[^"]+)"/)?.[1];
				expect(`${path} ${source && existsSync(join(dist, source))}`).toBe(`${path} true`);
				expect(tag).toMatch(/\balt="[^"]{20,}"/);
				checked.push(source!);
			}
		}
		expect(checked.sort()).toEqual(['/img/bench-press.webp', '/img/goose-arc.svg', '/img/goose-verify.svg']);
	});
});

describe('architecture page', () => {
	test('shows every diagram of its source, and the Markdown copy keeps the source', () => {
		const source = readFileSync(join(SITE, 'src/content/docs/architecture.md'), 'utf8');
		const blocks = [...source.matchAll(/```mermaid\n[\s\S]*?```/g)].map((match) => match[0]);
		const html = main(page('/architecture/'));
		expect(blocks.length).toBeGreaterThan(8);
		expect([...html.matchAll(/<figure class="lb-diagram"/g)].length).toBe(blocks.length);
		expect([...html.matchAll(/<svg [^>]*role="img" aria-label="[^"]+"/g)].length).toBe(blocks.length);
		const markdown = read('architecture/index.md');
		expect(blocks.filter((block) => !markdown.includes(block))).toEqual([]);
	});
});

describe('environment page', () => {
	test('shows the same version table as ENVIRONMENT.md, in alphabetical order', () => {
		const table = page('/environment/').match(/<table[^>]*data-versions[\s\S]*?<\/table>/)![0];
		const rows = [...table.split('<tbody')[1]!.matchAll(/<tr\b[\s\S]*?<\/tr>/g)].map((row) =>
			[...row[0].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g)].map((cell) => text(cell[1]!)),
		);
		const expected = documentVersions().sort((a, b) => a[0]!.localeCompare(b[0]!, 'en-GB'));
		expect(expected.length).toBe(9);
		expect(rows).toEqual(expected);
	});

	test('shows the recorded load of every session', () => {
		const html = page('/environment/');
		for (const session of data().sessions) {
			const row = html.match(new RegExp(`<li data-load="${session.id}"[\\s\\S]*?</li>`))![0];
			expect(text(row)).toContain(
				`${session.load1.min.toFixed(2)} to ${session.load1.max.toFixed(2)}`,
			);
		}
	});
});

describe('data endpoint', () => {
	test('serves the generated data, without a timing for a benched cell', () => {
		const served = parseJson(read('data/substrate.json'), 'data/substrate.json') as SiteData;
		expect(served).toEqual(data());
		const cells = served.sessions.flatMap((session) => session.rows.flatMap((row) => row.cells));
		const benched = cells.filter((cell) => cell.benched);
		expect(benched.length).toBe(56);
		for (const cell of benched) expect(Object.keys(cell).sort()).toEqual(['benched', 'port']);
	});
});

describe('llms.txt', () => {
	test('links the Markdown of every built page, and every link on this host exists', () => {
		const links = [...read('llms.txt').matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1]!);
		const paths = links
			.filter((link) => link.startsWith(`${ORIGIN}/`))
			.map((link) => link.slice(ORIGIN.length));
		const pages = paths.filter((path) => path.endsWith('/index.md'));
		expect(pages.map((path) => path.slice(0, -'index.md'.length)).sort()).toEqual(builtPaths());
		const missing = paths.filter(
			(path) => !existsSync(join(dist, path.endsWith('/') ? `${path}index.html` : path)),
		);
		expect(missing).toEqual([]);
	});

	test('states the rule about ratios, and each verdict matches the data', () => {
		const llms = read('llms.txt');
		expect(llms).toContain(
			'A ratio below 1.00 means the port ran faster than our Rust reference code, not that the language beat Rust.',
		);
		const names = new Map(Object.values(LANGUAGES).map((item) => [item.slug, item.name]));
		const expected = data().verdicts.map(
			(item) =>
				`- ${names.get(item.language)}, ${WORKLOAD_LABELS[item.workload]}: ${VERDICT_LABELS[item.verdict]}. ${item.reason}`,
		);
		const section = llms.split('## Verdicts')[1]!.split('## Pages')[0]!;
		const lines = section.split('\n').filter((line) => line.startsWith('- '));
		expect(lines.sort()).toEqual(expected.sort());
	});
});

describe('rss.xml', () => {
	test('holds every post and every correction, newest first, with valid dates', async () => {
		// xml.etree refuses a document that is not well formed.
		const script = [
			'import json, sys, xml.etree.ElementTree as tree',
			'items = tree.parse(sys.argv[1]).iter("item")',
			'print(json.dumps([{child.tag: child.text for child in item} for item in items]))',
		].join('\n');
		const { code, out, err } = await run(['python3', '-c', script, join(dist, 'rss.xml')], REPO);
		if (code !== 0) throw new Error(err);
		const items = parseJson(out, 'rss.xml items') as Record<string, string>[];
		const days = items.map((item) => new Date(item.pubDate!).toISOString().slice(0, 10));
		expect(days).toEqual([...days].sort().reverse());
		const expected = [
			...POSTS.map((post) => `${post.date} ${ORIGIN}${post.url}`),
			...CORRECTIONS.map((item) => `${item.date} ${ORIGIN}/corrections/#${item.id}`),
		];
		expect(items.map((item, index) => `${days[index]} ${item.link}`).sort()).toEqual(expected.sort());
	});
});

describe('links to the repository', () => {
	const REPO_LINK = /https:\/\/github\.com\/terraphim\/lang-bench\/(?:tree|blob)\/main\/([^"#)\s]+)/g;

	test('every linked file and folder exists in this repository, and the link fits its kind', () => {
		const missing: string[] = [];
		let checked = 0;
		for (const name of readdirSync(dist, { recursive: true, encoding: 'utf8' })) {
			if (!/\.(html|txt|xml|json)$/.test(name)) continue;
			for (const [link, path] of read(name).matchAll(REPO_LINK)) {
				const found = statSync(join(REPO, path!), { throwIfNoEntry: false });
				const kind = link.includes('/lang-bench/tree/') ? 'folder' : 'file';
				if (!found || found.isDirectory() !== (kind === 'folder')) missing.push(`${name}: ${kind} ${path}`);
				checked += 1;
			}
		}
		expect(missing).toEqual([]);
		expect(checked).toBeGreaterThan(6);
	});

	/** Paths that a piece of HTML links to in the repository, each one once, in order. */
	const linkedPaths = (html: string) => [
		...new Set([...html.matchAll(REPO_LINK)].map((match) => match[1]!)),
	];
	const RAW = 'benchmarks/substrate/results/raw';
	/** The raw files of a session that are in this repository. */
	const rawFiles = (id: string) =>
		[`${id}.json`, `${id.replace('interleave-', 'run-')}.log`]
			.map((name) => `${RAW}/${name}`)
			.filter((name) => existsSync(join(REPO, name)));

	test('each language page links to its source, its build commands and its sessions only', () => {
		for (const { slug, source } of Object.values(LANGUAGES)) {
			const html = page(`/languages/${slug}/`);
			const own = slug === 'rust-reference' ? 'reference/rust' : `ports/${slug}`;
			const sessions = data().sessions.filter((session) =>
				session.ports.some((port) => port.language === slug),
			);
			expect({ slug, source, linked: linkedPaths(html).sort() }).toEqual({
				slug,
				source: `benchmarks/substrate/${own}`,
				linked: [
					`benchmarks/substrate/${own}`,
					'benchmarks/substrate/ENVIRONMENT.md',
					...sessions.flatMap((session) => rawFiles(session.id)),
				].sort(),
			});
			expect({ slug, says: /not published/i.test(html) }).toEqual({ slug, says: false });
		}
	});

	test('every page with a chart or a results table links to the raw files of those sessions', () => {
		let checked = 0;
		for (const path of builtPaths()) {
			const html = main(page(path));
			const shown = new Set(
				[...html.matchAll(/\bdata-(?:session|chart)="([^"]+)"/g)].map((match) => match[1]!),
			);
			const sources = [...html.matchAll(/<p[^>]*data-source="([^"]+)"[\s\S]*?<\/p>/g)];
			expect({ path, sources: sources.map((match) => match[1]!) }).toEqual({
				path,
				sources: [...shown],
			});
			// The source line comes after the chart and the table of its session, before the next session.
			const order = [...html.matchAll(/\bdata-(session|chart|source)="([^"]+)"/g)]
				.map(([, kind, id]) => (kind === 'source' ? 'source ' : 'shown ') + id)
				.filter((item, index, all) => item !== all[index - 1]);
			expect({ path, order }).toEqual({
				path,
				order: [...shown].flatMap((id) => ['shown ' + id, 'source ' + id]),
			});
			for (const [link, id] of sources) {
				expect(linkedPaths(link)).toEqual(rawFiles(id!));
				expect(link).toContain('href="/reproduce/"');
				checked += 1;
			}
		}
		expect(checked).toBeGreaterThanOrEqual(12);
	});

	test('every raw session has a run log, except the Mac and the files that hold their own order and load', () => {
		const without = data().sessions.filter((session) => rawFiles(session.id).length !== 2);
		const selfContained = without.filter((session) => {
			const file = join(REPO, RAW, `${session.id}.json`);
			const raw = parseJson(readFileSync(file, 'utf8'), file);
			if (raw.schema_version !== 1 || !(raw.config.shuffle_seed > 0)) return false;
			const rows: { round: number; lang: string; load1: unknown; load1_after: unknown }[] = raw.rows;
			const rounds = Array.from({ length: raw.config.rounds }, (_, round) =>
				rows.filter((row) => row.round === round).map((row) => row.lang),
			);
			// Each round is one block that holds every language once, and the order changes between rounds.
			expect(rows.map((row) => [row.round, row.lang])).toEqual(
				rounds.flatMap((order, round) => order.map((lang) => [round, lang])),
			);
			const languages = [...raw.config.languages].sort();
			expect(languages.length).toBeGreaterThanOrEqual(4);
			for (const round of rounds) expect([...round].sort()).toEqual(languages);
			expect(new Set(rounds.map(String)).size).toBeGreaterThan(1);
			for (const row of rows) {
				expect([typeof row.load1, typeof row.load1_after]).toEqual(['number', 'number']);
			}
			return true;
		});
		expect(selfContained.length).toBe(12);
		expect(without.filter((session) => !selfContained.includes(session)).map((session) => session.id)).toEqual([
			'interleave-macos-loaded',
		]);
	});

	test('every post links to its code and raw data above the text, and to its commands', () => {
		const reproduce = page('/reproduce/');
		for (const { id, url } of POSTS) {
			const { code, data: raw, missing } = POST_SOURCES[id];
			expect(code.length * raw.length * missing.length).toBeGreaterThan(0);
			const expected = [...code, ...raw].map((source) => source.path).sort();
			const head = main(page(url)).split('<h2')[0]!;
			expect({ id, linked: linkedPaths(head).sort() }).toEqual({ id, linked: expected });
			expect(head).toContain(`href="/reproduce/#${id}"`);
			const section = reproduce.match(new RegExp(`<section data-post="${id}">[\\s\\S]*?</section>`))![0];
			expect(section).toContain(`id="${id}"`);
			expect(linkedPaths(section).sort()).toEqual(expected);
			for (const item of missing) expect(text(section)).toContain(item.replaceAll('`', ''));
		}
	});

	test('every language page says what was proved or checked', () => {
		for (const slug of Object.keys(LANGUAGES)) {
			const section = page(`/languages/${slug}/`).split('<h2 id="proof-and-checking">')[1]!.split('<h2')[0]!;
			const shown = text(section.split('</h2>')[1]!).trim();
			expect({ slug, empty: shown === '' }).toEqual({ slug, empty: false });
		}
	});

	test('a language page shows its benched sessions last', () => {
		const headings = [...page('/languages/goose/').matchAll(/<h3 id="(interleave-[^"]+)"/g)];
		const repaired = headings.map((match) => match[1]!.startsWith('interleave-goose-'));
		expect(repaired).toEqual([true, true, true, true, false, false, false, false, false, false, false]);
	});

	test('each post links to the sessions that it reports', () => {
		// Written from the text of the posts, not from POST_SOURCES.
		const reported: Record<string, string[]> = {
			'bloodrust-carnage': [],
			dewdrop: [
				'interleave-dewdrop-session1',
				'interleave-dewdrop-session2',
				'interleave-dewdrop-seeds-a',
				'interleave-dewdrop-seeds-b',
			],
			timed: ['interleave-rattle-session1', 'interleave-rattle-session2', 'interleave-seeds-a', 'interleave-seeds-b'],
			ports: [],
			subrosa: [],
			blood: ['interleave-blood-session1', 'interleave-blood-session2'],
			rattle: ['interleave-linux-session1', 'interleave-linux-session2'],
			six: ['interleave-linux-session1', 'interleave-linux-session2', 'interleave-macos-loaded'],
			specs: [],
			goose: [
				'interleave-goose-session1',
				'interleave-goose-session2',
				'interleave-goose-seeds-a',
				'interleave-goose-seeds-b',
			],
		};
		for (const { id } of POSTS) {
			const linked = POST_SOURCES[id].data.filter((source) => source.path.startsWith(RAW));
			const ids = linked.map((source) => source.path.slice(RAW.length + 1, -'.json'.length));
			expect({ id, ids }).toEqual({ id, ids: reported[id]! });
			for (const [index, { label }] of linked.entries()) {
				const rounds = label.match(/(\d+) rounds/)?.[1];
				const session = data().sessions.find((item) => item.id === ids[index])!;
				if (rounds) expect({ label, rounds: session.rounds }).toEqual({ label, rounds: Number(rounds) });
			}
		}
	});

	test('the counts of terraphim-core in the Subrosa post are those of the raw files', () => {
		const runs = (file: string) =>
			[
				...readFileSync(join(REPO, 'benchmarks/subrosa/results', file), 'utf8').matchAll(
					/^run \d: exit \d, (\d+) cases, (\d+) reused, (\d+) failed$/gm,
				),
			].map((match) => match.slice(1).map(Number));
		const plain = runs('2026-12-29-terraphim-core.txt');
		const fixed = runs('2026-12-29-terraphim-core-fixed-clock.txt');
		expect(plain).toEqual([
			[692, 0, 0],
			[692, 588, 0],
			[692, 588, 0],
		]);
		expect(fixed).toEqual([
			[692, 0, 1],
			[692, 647, 1],
			[692, 647, 1],
		]);
		const post = text(main(page(POSTS.find(({ id }) => id === 'subrosa')!.url)));
		expect(post).toContain('has 692 test cases');
		expect(post).toContain('Subrosa reused 588 of them');
		expect(post).toContain('The number rose to 647.');
	});

	test('the counts in the specification post are those of its tables', () => {
		const rows = (name: string) =>
			readFileSync(join(REPO, 'benchmarks/search-ports/results', name), 'utf8')
				.trim()
				.split('\n')
				.slice(1)
				.map((line) => line.split('\t'));
		const wrong = rows('spec-check.tsv');
		const count = (document: string, fault: string) =>
			wrong.filter((row) => row[0]!.startsWith(document) && row[5]!.startsWith(fault)).length;
		const tables = [...page('/posts/747-requirements-33-wrong/').matchAll(/<table[\s\S]*?<\/table>/g)].map((table) =>
			[...table[0].matchAll(/<tr[\s\S]*?<\/tr>/g)].slice(1).map((row) =>
				[...row[0].matchAll(/<t[dh][\s\S]*?<\/t[dh]>/g)].map((cell) => text(cell[0])),
			),
		);
		const documents = ['terraphim-grep-3.1.3', 'terraphim-grep-current-main', 'fff-search', 'ripgrep', ''];
		expect(tables[0]!.map((row) => row.slice(2).map(Number))).toEqual(
			documents.map((name) => [count(name, ''), count(name, 'text'), count(name, 'program')]),
		);
		expect(tables[1]!.map((row) => Number(row[1]))).toEqual(
			['run', 'source', 'Z3', 'TLA+'].map((tool) => wrong.filter((row) => row[4]!.startsWith(tool)).length),
		);
		const results = rows('spec-rows.tsv');
		expect(tables[3]!.map((row) => row.slice(1).map(Number))).toEqual(
			['same', 'different'].map((value) => [3, 4, 5].map((port) => results.filter((row) => row[port] === value).length)),
		);
		const lead = text(main(page('/posts/747-requirements-33-wrong/')));
		const anyPort = results.filter((row) => row.slice(3, 6).includes('different')).length;
		expect([results.length, anyPort]).toEqual([22, 5]);
		expect(lead).toContain('Seventeen give the same result in the original and in all three ports. The other five differ');
	});

	test('every experiment folder of this repository is linked from Reproduce', () => {
		const folders = readdirSync(join(REPO, 'benchmarks'), { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.map((entry) => `benchmarks/${entry.name}/`);
		const linked = linkedPaths(page('/reproduce/'));
		const missing = folders.filter((folder) => !linked.some((path) => path.startsWith(folder)));
		expect(folders.length).toBeGreaterThanOrEqual(3);
		expect(missing).toEqual([]);
	});

	test('every link to a heading of a repository document finds that heading', () => {
		const anchors = new Set(
			builtPaths().flatMap((path) =>
				[...page(path).matchAll(/lang-bench\/blob\/main\/([^"#]+\.md)#([^"]+)"/g)].map(
					(match) => `${match[1]}#${match[2]}`,
				),
			),
		);
		expect(anchors.size).toBe(Object.keys(LANGUAGES).length);
		for (const anchor of anchors) {
			const [file, id] = anchor.split('#') as [string, string];
			const ids = [...readFileSync(join(REPO, file), 'utf8').matchAll(/^#+ (.+)$/gm)].map((match) =>
				match[1]!.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s/g, '-'),
			);
			expect(ids).toContain(id);
		}
	});

	test('the seeds and the commands on Reproduce are those in the Goose README', () => {
		const readme = readFileSync(join(REPO, 'benchmarks/substrate/ports/goose/README.md'), 'utf8');
		const section = readme.split('## The B+ tree defect')[1]!.split('\n## ')[0]!;
		const rows = [...section.matchAll(/^\| (default|\d+) \| (.+?) \|/gm)];
		const table = main(page('/reproduce/')).match(/<table[\s\S]*?<\/table>/)![0];
		const shown = [...table.matchAll(/<th scope="row"[^>]*>([\s\S]*?)<\/th>/g)].map((match) =>
			text(match[1]!).toLowerCase(),
		);
		expect(shown).toEqual(rows.map((row) => row[1]!));
		expect(rows.length).toBe(5);
		// The page adds the folder change and names the Rust program by its variable.
		const commands = section.match(/```sh\n([\s\S]*?)```/)![1]!.trim().replace('/path/to/bin/rust', '"$BIN/rust"');
		expect(commands.split('\n').length).toBe(5);
		// The copy button holds the code of its block, with U+007F between the lines.
		const blocks = [...page('/reproduce/').matchAll(/data-code="([^"]*)"/g)].map((match) =>
			decode(match[1]!).replaceAll('\u007f', '\n'),
		);
		expect(blocks.filter((block) => block.includes('old-btree')).join()).toBe(`cd benchmarks/substrate/ports/goose\n${commands}`);
	});

	test('no page repeats the wrong count of corpus cases, except the dated post and its correction', () => {
		const wrong = builtPaths().filter((path) => /\b340\b/.test(text(main(page(path)))));
		expect(wrong).toEqual(['/corrections/', '/posts/goose-substrate-packages-bitexact-rust-port/']);
	});

	test('every port folder in this repository has a source link', () => {
		const ports = 'benchmarks/substrate/ports';
		const published = readdirSync(join(REPO, ports), { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.map((entry) => `${ports}/${entry.name}`);
		const linked = Object.values(LANGUAGES)
			.map((item) => item.source)
			.filter((source) => source.startsWith(ports));
		expect(linked.sort()).toEqual(published.sort());
	});
});

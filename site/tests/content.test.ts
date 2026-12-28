/** Acceptance tests on the pages, feeds and endpoints of the built site. */
import { beforeAll, describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { CORRECTIONS } from '../src/data/corrections';
import { LANGUAGES } from '../src/data/languages';
import { SIDEBAR_PAGES } from '../src/data/pages';
import { POSTS } from '../src/data/posts';
import { VERDICT_LABELS, WORKLOAD_LABELS, type SiteData } from '../src/data/types';
import { BUILD_TIMEOUT, REPO, SITE, build, htmlFiles, run } from './helpers';

const ORIGIN = 'https://lang-bench.dev';
const dist = join(SITE, 'dist');
const read = (name: string) => readFileSync(join(dist, name), 'utf8');
const page = (path: string) => read(join(path, 'index.html'));
const data = () =>
	JSON.parse(readFileSync(join(SITE, 'src/generated/substrate.json'), 'utf8')) as SiteData;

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
		.replaceAll('&#39;', "'")
		.replaceAll('&apos;', "'")
		.replaceAll('&amp;', '&');
/** Visible text of a piece of HTML, with one space between words. */
const text = (html: string) => decode(html.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const main = (html: string) => html.match(/<main\b[\s\S]*<\/main>/)![0];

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
			'/languages/',
			'/the-bench/',
			'/compared/rattle/',
			'/method/',
			'/environment/',
			'/corrections/',
			'/posts/',
			'/data/',
		];
		expect(SIDEBAR_PAGES.map((item) => item.path)).toEqual(expected);
		expect(links.filter((href, index) => links.indexOf(href) === index)).toEqual(expected);
	});

	test('the home page and the posts page show every post with its date, newest first', () => {
		const dates = POSTS.map((post) => post.date);
		expect(dates as string[]).toEqual([...dates].sort().reverse());
		for (const path of ['/', '/posts/']) {
			const html = main(page(path));
			const shown = [...html.matchAll(/<time datetime="([^"]+)"/g)].map((match) => match[1]!);
			expect(shown).toEqual(dates);
			for (const post of POSTS) expect(html).toContain(`href="${post.url}"`);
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

	test('the Rattle page says that nothing was benchmarked, and shows no speed', () => {
		const shown = text(main(page('/compared/rattle/')));
		expect(shown).toContain('Not benchmarked. We did not build Rattle, and we have no port.');
		expect(shown).not.toMatch(/\d+(\.\d+)?x\b/);
		expect(shown).not.toMatch(/\d\s?(ns|µs|ms|seconds|minutes|hours)\b/);
		expect(shown).not.toMatch(/\b(fast|faster|slow|slower)\b/i);
	});
});

describe('environment page', () => {
	test('shows the same version table as ENVIRONMENT.md, in alphabetical order', () => {
		const table = page('/environment/').match(/<table[^>]*data-versions[\s\S]*?<\/table>/)![0];
		const rows = [...table.split('<tbody')[1]!.matchAll(/<tr\b[\s\S]*?<\/tr>/g)].map((row) =>
			[...row[0].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g)].map((cell) => text(cell[1]!)),
		);
		const expected = documentVersions().sort((a, b) => a[0]!.localeCompare(b[0]!, 'en-GB'));
		expect(expected.length).toBe(7);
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
		const served = JSON.parse(read('data/substrate.json')) as SiteData;
		expect(served).toEqual(data());
		const cells = served.sessions.flatMap((session) => session.rows.flatMap((row) => row.cells));
		const benched = cells.filter((cell) => cell.benched);
		expect(benched.length).toBe(40);
		for (const cell of benched) expect(Object.keys(cell).sort()).toEqual(['benched', 'port']);
	});
});

describe('llms.txt', () => {
	test('lists every built page, and every link on this host exists', () => {
		const links = [...read('llms.txt').matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1]!);
		const paths = links
			.filter((link) => link.startsWith(`${ORIGIN}/`))
			.map((link) => link.slice(ORIGIN.length));
		expect(paths.filter((path) => path.endsWith('/')).sort()).toEqual(builtPaths());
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
		const items = JSON.parse(out) as Record<string, string>[];
		const days = items.map((item) => new Date(item.pubDate!).toISOString().slice(0, 10));
		expect(days).toEqual([...days].sort().reverse());
		const expected = [
			...POSTS.map((post) => `${post.date} ${post.url}`),
			...CORRECTIONS.map((item) => `${item.date} ${ORIGIN}/corrections/#${item.id}`),
		];
		expect(items.map((item, index) => `${days[index]} ${item.link}`).sort()).toEqual(expected.sort());
	});
});

describe('links to the repository', () => {
	const REPO_LINK = /https:\/\/github\.com\/terraphim\/lang-bench\/(?:tree|blob)\/main\/([^"#)\s]+)/g;

	test('every linked file and folder exists in this repository', () => {
		const missing: string[] = [];
		let checked = 0;
		for (const name of readdirSync(dist, { recursive: true, encoding: 'utf8' })) {
			if (!/\.(html|txt|xml|json)$/.test(name)) continue;
			for (const [, path] of read(name).matchAll(REPO_LINK)) {
				if (!existsSync(join(REPO, path!))) missing.push(`${name}: ${path}`);
				checked += 1;
			}
		}
		expect(missing).toEqual([]);
		expect(checked).toBeGreaterThan(6);
	});

	test('each language page has either a source link or the "not published" sentence', () => {
		for (const { slug, source } of Object.values(LANGUAGES)) {
			const html = page(`/languages/${slug}/`);
			const linked = [...html.matchAll(REPO_LINK)].map((match) => match[1]!);
			const says = html.includes('The source of this port is not published yet.');
			expect({ slug, linked, says }).toEqual({ slug, linked: source ? [source] : [], says: !source });
		}
	});

	test('every port folder in this repository has a source link', () => {
		const ports = 'benchmarks/substrate/ports';
		const published = readdirSync(join(REPO, ports), { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.map((entry) => `${ports}/${entry.name}`);
		const linked = Object.values(LANGUAGES)
			.map((item) => item.source ?? '')
			.filter((source) => source.startsWith(ports));
		expect(linked.sort()).toEqual(published.sort());
	});
});

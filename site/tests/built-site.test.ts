/**
 * Acceptance tests on the built site. They run the real build and read the real
 * HTML, so they also catch a component that shows the wrong field.
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { checkLlmsMarkdown } from '../scripts/check-llms-md';
import { BUILD_TIMEOUT, REPO, SITE, build, htmlFiles, run } from './helpers';

const RESULTS = 'benchmarks/substrate/results';
const ENVIRONMENT = 'benchmarks/substrate/ENVIRONMENT.md';
const SEARCH_RESULTS = 'benchmarks/search-ports/results';

const temporary: string[] = [];
afterAll(() => {
	for (const dir of temporary) rmSync(dir, { recursive: true, force: true });
});

/** A separate copy of the site and the raw files, so a test can damage a raw file. */
function copyOfRepo(): { site: string; raw: string } {
	// Inside the site folder, so that the copy finds node_modules in a parent folder.
	// Astro cannot build through a symlink to node_modules.
	const parent = join(SITE, '.test-copies');
	mkdirSync(parent, { recursive: true });
	const root = mkdtempSync(join(parent, 'copy-'));
	temporary.push(root);
	for (const name of ['astro.config.mjs', 'package.json', 'tsconfig.json', 'public', 'src']) {
		cpSync(join(SITE, name), join(root, 'site', name), { recursive: true });
	}
	// Without this, a check that never ran would find the data of the main build.
	rmSync(join(root, 'site/src/generated'), { recursive: true, force: true });
	cpSync(join(REPO, RESULTS, 'raw'), join(root, RESULTS, 'raw'), { recursive: true });
	cpSync(join(REPO, ENVIRONMENT), join(root, ENVIRONMENT));
	cpSync(join(REPO, SEARCH_RESULTS), join(root, SEARCH_RESULTS), { recursive: true });
	return { site: join(root, 'site'), raw: join(root, RESULTS, 'raw') };
}

interface TableCell {
	session: string;
	metric: string;
	/** Port id, or "Rust" for the reference column. */
	port: string;
	text: string;
}

/** Reads every results table in one HTML page. */
function tableCells(html: string): TableCell[] {
	const cells: TableCell[] = [];
	let session = '';
	let metric = '';
	let current: TableCell | undefined;
	new HTMLRewriter()
		.on('table[data-session]', {
			element(el) {
				session = el.getAttribute('data-session') ?? '';
			},
		})
		.on('table[data-session] tr[data-metric]', {
			element(el) {
				metric = el.getAttribute('data-metric') ?? '';
			},
		})
		.on('table[data-session] tr[data-metric] td', {
			element(el) {
				current = { session, metric, port: el.getAttribute('data-port') ?? 'Rust', text: '' };
				cells.push(current);
			},
			text(chunk) {
				if (current) current.text += chunk.text;
			},
		})
		.transform(html);
	return cells.map((cell) => ({ ...cell, text: cell.text.trim() }));
}

/** Expected text for each cell, keyed "session/metric/port", from summarize.py. */
async function expectedFromPython(): Promise<Map<string, string>> {
	const { code, out, err } = await run(['python3', join(REPO, RESULTS, 'summarize.py')], REPO);
	if (code !== 0) throw new Error(err);
	const expected = new Map<string, string>();
	let session = '';
	let ports: string[] = [];
	for (const line of out.split('\n')) {
		const heading = line.match(/^### (.+)\.json$/);
		if (heading) session = heading[1]!;
		if (!line.startsWith('|')) continue;
		const parts = line.split('|').slice(1, -1).map((part) => part.trim());
		if (parts[0] === 'Metric') ports = parts.slice(2);
		const metric = parts[0]!.match(/\((\w+_ns)\)$/)?.[1];
		if (!metric) continue;
		expected.set(`${session}/${metric}/Rust`, parts[1]!);
		ports.forEach((port, index) => {
			const ratio = parts[index + 2]!.match(/\(([\d.]+)x\)$/)?.[1];
			if (!ratio) throw new Error(`no ratio in ${line}`);
			expected.set(`${session}/${metric}/${port}`, ratio);
		});
	}
	return expected;
}

/** The sessions named interleave-goose-* timed the repaired B+ tree. All older ones timed the defect. */
const isBenched = (cell: { session: string; metric: string; port: string }) =>
	cell.port.startsWith('Goose') &&
	cell.metric.startsWith('bt_') &&
	!cell.session.startsWith('interleave-goose-');

describe('built site', () => {
	const dist = join(SITE, 'dist');
	let expected: Map<string, string>;

	beforeAll(async () => {
		rmSync(dist, { recursive: true, force: true });
		const [result, table] = await Promise.all([build(SITE), expectedFromPython()]);
		if (result.code !== 0) throw new Error(result.all);
		expected = table;
	}, BUILD_TIMEOUT);

	test('the results page shows every cell of summarize.py, and benched cells show no number', () => {
		// 17 sessions, eight metrics: Rust plus 3, 3, 6, 6, 7, 5, 5, 3, 3 and eight times 3 ports.
		expect(expected.size).toBe(8 * (4 + 4 + 7 + 7 + 8 + 6 + 6 + 4 + 4 + 8 * 4));
		const cells = tableCells(readFileSync(join(dist, 'results/substrate/index.html'), 'utf8'));
		const shown = new Map(cells.map((c) => [`${c.session}/${c.metric}/${c.port}`, c.text]));
		expect(cells.length).toBe(expected.size);
		expect([...shown.keys()].sort()).toEqual([...expected.keys()].sort());
		for (const cell of cells) {
			const key = `${cell.session}/${cell.metric}/${cell.port}`;
			expect(`${key} ${cell.text}`).toBe(
				`${key} ${isBenched(cell) ? 'benched' : expected.get(key)}`,
			);
		}
	});

	test('every table on every other page agrees with summarize.py', () => {
		let compared = 0;
		for (const file of htmlFiles(dist)) {
			for (const cell of tableCells(readFileSync(file, 'utf8'))) {
				const key = `${cell.session}/${cell.metric}/${cell.port}`;
				expect(`${file} ${key} ${cell.text}`).toBe(
					`${file} ${key} ${isBenched(cell) ? 'benched' : expected.get(key)}`,
				);
				compared += 1;
			}
		}
		expect(compared).toBeGreaterThan(expected.size);
	});

	test('no table mixes the Mac session with Linux sessions', () => {
		for (const file of htmlFiles(dist)) {
			const html = readFileSync(file, 'utf8');
			for (const table of html.match(/<table[\s\S]*?<\/table>/g) ?? []) {
				const sessions = new Set(tableCells(table).map((cell) => cell.session));
				expect(sessions.size).toBeLessThanOrEqual(1);
			}
		}
	});

	test('every chart shows the ratios of summarize.py, with each dot in its place', () => {
		let onResults = 0;
		for (const file of htmlFiles(dist)) {
			for (const chart of readFileSync(file, 'utf8').split('data-chart="').slice(1)) {
				const session = chart.slice(0, chart.indexOf('"'));
				const [min, max] = session.includes('macos') ? [0.1, 130] : [0.1, 30];
				const lines = [...chart.matchAll(/style="--rust: ([\d.]+)%"/g)].map((match) => match[1]);
				const rust = ((100 * Math.log(1 / min!)) / Math.log(max! / min!)).toFixed(2);
				const panels = chart.match(/class="lb-chart-panel"/g) ?? [];
				expect(panels.length).toBeGreaterThan(0);
				expect(lines.length).toBe(panels.length);
				expect({ file, session, lines }).toEqual({ file, session, lines: lines.map(() => rust) });
				for (const row of chart.match(/<div class="lb-chart-row[\s\S]*?<\/div>/g) ?? []) {
					const port = row.match(/data-chart-port="([^"]+)"/)![1]!;
					const metric = row.match(/data-chart-metric="([^"]+)"/)![1]!;
					const shown = row.match(/data-chart-metric[^>]*>([^<]+)</)![1]!.trim();
					const dot = row.match(/lb-chart-dot"[^>]*left: ([\d.]+)%/)?.[1];
					const key = `${session}/${metric}/${port}`;
					if (file.endsWith('results/substrate/index.html')) onResults += 1;
					if (isBenched({ session, metric, port })) {
						expect(`${file} ${key} ${shown} ${dot}`).toBe(`${file} ${key} benched undefined`);
						continue;
					}
					expect(`${file} ${key} ${shown}`).toBe(`${file} ${key} ${expected.get(key)}`);
					// The text has two decimals, and the place of the dot has two decimals of a percent.
					const ratio = min! * (max! / min!) ** (Number(dot) / 100);
					expect(Math.abs(ratio - Number(shown))).toBeLessThan(0.0051 + ratio * 0.001);
				}
			}
		}
		// Eight metrics for the 41 ports of the nine older sessions and 12 each of the four Goose and four Dewdrop sessions.
		expect(onResults).toBe(8 * (41 + 12 + 12));
	});

	test('every page has a Markdown version that llms.txt links', async () => {
		expect(await checkLlmsMarkdown(dist)).toEqual([]);
		const linked = readFileSync(join(dist, 'llms.txt'), 'utf8').match(/index\.md\)/g) ?? [];
		expect(linked.length).toBe(htmlFiles(dist).length - 1);
	});

	test('pages load nothing from another host', () => {
		const external: string[] = [];
		const files = readdirSync(dist, { recursive: true, encoding: 'utf8' });
		for (const name of files) {
			if (!/\.(html|css|svg)$/.test(name)) continue;
			const text = readFileSync(join(dist, name), 'utf8');
			const loads = [
				...text.matchAll(/<(?:script|img|iframe|source)\b[^>]*\bsrc="(?:https?:)?\/\/[^"]+"/g),
				...text.matchAll(/<link\b(?=[^>]*\brel="(?:stylesheet|preload|preconnect|icon|modulepreload|shortcut icon)")[^>]*\bhref="(?:https?:)?\/\/(?!lang-bench\.dev\/)[^"]+"/g),
				...text.matchAll(/url\(\s*["']?(?:https?:)?\/\/[^)]+\)/g),
				...text.matchAll(/@import\s+["'](?:https?:)?\/\/[^"']+/g),
			];
			external.push(...loads.map((match) => `${name}: ${match[0]}`));
		}
		expect(external).toEqual([]);
	});

	test('every parent address has a page or a redirect to one', () => {
		const rules = new Map(
			readFileSync(join(dist, '_redirects'), 'utf8')
				.split('\n')
				.filter((line) => line.startsWith('/'))
				.map((line) => line.split(' ') as [string, string, string])
				.map(([from, to, status]) => {
					// A browser keeps a 301, so a page that we add here later would stay hidden.
					expect({ from, status }).toEqual({ from, status: '302' });
					return [from, to];
				}),
		);
		const hasPage = (path: string) => existsSync(join(dist, path, 'index.html'));
		for (const [from, to] of rules) {
			expect({ from, page: hasPage(from) }).toEqual({ from, page: false });
			expect({ to, page: hasPage(to) }).toEqual({ to, page: true });
		}
		const parents = htmlFiles(dist)
			.filter((file) => file.endsWith('/index.html'))
			.map((file) => file.slice(dist.length, -'/index.html'.length).replace(/[^/]+$/, ''))
			.filter((path) => path !== '' && !hasPage(path));
		expect(new Set(parents)).toEqual(new Set(['/results/', '/compared/']));
		for (const path of parents) {
			expect(rules.has(path)).toBe(true);
			expect(rules.has(path.slice(0, -1))).toBe(true);
		}
	});

	test('every table that can scroll is a named region with keyboard focus', () => {
		let tables = 0;
		for (const file of htmlFiles(dist)) {
			const html = readFileSync(file, 'utf8');
			for (const match of html.matchAll(/<table\b/g)) {
				const before = html.slice(0, match.index).trimEnd();
				const region = before.slice(before.lastIndexOf('<'));
				expect(`${file} ${region}`).toMatch(/ class="lb-table-wrap[ "]/);
				expect(`${file} ${region}`).toMatch(/ tabindex="0"/);
				expect(`${file} ${region}`).toMatch(/ role="region"/);
				expect(`${file} ${region}`).toMatch(/ aria-label="[^"]{4,}"/);
				tables += 1;
			}
		}
		expect(tables).toBeGreaterThan(40);
	});

	test('internal links reach a page that exists', () => {
		const missing: string[] = [];
		for (const file of htmlFiles(dist)) {
			const html = readFileSync(file, 'utf8');
			for (const [, href] of html.matchAll(/<a\b[^>]*\bhref="(\/[^"#?]*)/g)) {
				const target = join(dist, decodeURI(href!));
				const ok = href!.endsWith('/') ? existsSync(join(target, 'index.html')) : existsSync(target);
				if (!ok) missing.push(`${file.slice(dist.length)} -> ${href}`);
			}
		}
		expect([...new Set(missing)]).toEqual([]);
	});
});

describe('the build stops on a wrong output', () => {
	const SESSION = 'interleave-linux-session1.json';

	type Row = Record<string, unknown>;
	type Damage = (rows: Row[]) => Row[];

	const lastDigit = (value: string) => value.slice(0, -1) + ((Number(value.at(-1)) + 1) % 10);
	const firstPart = (value: string) => value.replace(/^\d+/, lastDigit);

	/** Changes one output in the first run of a port, as a wrong port would. */
	const plant =
		(port: string, output: string, edit: (value: string) => string): Damage =>
		(rows) => {
			const index = rows.findIndex((row) => row.lang === port);
			return rows.map((row, i) => (i === index ? { ...row, [output]: edit(String(row[output])) } : row));
		};
	/** Changes one output in every run of one round, so that Rust and the ports still agree. */
	const plantInAll =
		(round: number, output: string): Damage =>
		(rows) =>
			rows.map((row) => (row.round === round ? { ...row, [output]: lastDigit(String(row[output])) } : row));
	const drop =
		(match: (row: Row) => boolean): Damage =>
		(rows) =>
			rows.filter((row) => !match(row));

	// The control proves that a failure below comes from the damage.
	const cases: { name: string; damage?: Damage; message: string[] }[] = [
		{ name: 'control: an unchanged copy builds', message: [] },
		{ name: 'V aHash', damage: plant('V', 'hash_sink', firstPart), message: ['port V', 'hash_sink'] },
		{ name: 'Goose dense hits', damage: plant('Goose', 'ac_hits', firstPart), message: ['port Goose', 'ac_hits'] },
		{ name: 'Goose packed hits', damage: plant('Goose', 'ac_hits', lastDigit), message: ['port Goose', 'ac_hits'] },
		{ name: 'Osprey map', damage: plant('Osprey', 'bt_sink', lastDigit), message: ['port Osprey', 'bt_sink'] },
		{
			name: 'Rust and every port wrong together',
			damage: plantInAll(3, 'hash_sink'),
			message: ['round 3', 'port Rust', 'hash_sink'],
		},
		{ name: 'every V run missing', damage: drop((row) => row.lang === 'V'), message: ['port V', 'missing'] },
		{ name: 'last round missing', damage: drop((row) => row.round === 10), message: ['round 10', 'no runs'] },
	];
	const results = new Map<string, Awaited<ReturnType<typeof build>> & { pages: boolean }>();

	beforeAll(async () => {
		await Promise.all(
			cases.map(async ({ name, damage }) => {
				const { site, raw } = copyOfRepo();
				if (damage) {
					const path = join(raw, SESSION);
					const before = JSON.parse(readFileSync(path, 'utf8')) as Row[];
					const after = damage(before);
					expect(after).not.toEqual(before);
					writeFileSync(path, JSON.stringify(after));
				}
				const result = await build(site);
				results.set(name, { ...result, pages: existsSync(join(site, 'dist/index.html')) });
			}),
		);
	}, BUILD_TIMEOUT);

	for (const { name, damage, message } of cases) {
		test(name, () => {
			const result = results.get(name)!;
			if (!damage) {
				expect(result.all).toContain('Complete!');
				expect(result.code).toBe(0);
				expect(result.pages).toBe(true);
				return;
			}
			expect(result.code).not.toBe(0);
			expect(result.pages).toBe(false);
			for (const part of [SESSION, ...message]) {
				expect(result.all).toContain(part);
			}
		});
	}
});

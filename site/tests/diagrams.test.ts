/** The diagrams of the Architecture page: their drawing, and what they say about the repository. */
import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { diagramHtml, diagramTitle } from '../src/integrations/diagrams';
import { REPO, SITE } from './helpers';

const page = readFileSync(join(SITE, 'src/content/docs/architecture.md'), 'utf8');
const sources = [...page.matchAll(/```mermaid\n([\s\S]*?)```/g)].map((match) => match[1]!.trim());
const labels = (source: string) =>
	[...source.matchAll(/[[{]"([^"]+)"[\]}]/g)].map((match) => match[1]!.split('<br/>'));

const benchmarks = join(REPO, 'benchmarks');
const roots = [REPO, join(SITE, 'src'), ...readdirSync(benchmarks).map((name) => join(benchmarks, name))];
const isThere = (path: string) => roots.some((root) => existsSync(join(root, path)));

describe('diagrams', () => {
	test('the page has a diagram for concepts, modules, services and components', () => {
		const titles = sources.map(diagramTitle);
		expect(new Set(titles).size).toBe(titles.length);
		for (const word of ['concepts', 'Components', 'Modules', 'Services']) {
			expect(titles.filter((title) => title.includes(word)).length).toBeGreaterThan(0);
		}
	});

	test('a diagram without a title stops the build', () => {
		expect(() => diagramHtml('flowchart TB\n  a["A"] --> b["B"]', 'x')).toThrow('%% title:');
	});

	test('every label of the source is in the drawing', () => {
		// The library shows the id of a box when an arrow names the box before its group does.
		const lost = sources.flatMap((source) => {
			const drawn = [...diagramHtml(source, 'x').matchAll(/<(?:text|tspan)\b[^>]*>([^<]+)</g)].map(
				(match) => match[1]!,
			);
			return labels(source)
				.flat()
				.filter((label) => !drawn.includes(label));
		});
		expect(lost).toEqual([]);
	});

	test('a drawing holds no style element, script or outside address', () => {
		for (const source of sources) {
			const html = diagramHtml(source, 'x').replace('http://www.w3.org/2000/svg', '');
			expect(html).not.toMatch(/<style|<script|https?:|url\((?!#x-)/);
		}
	});

	test('every path in a diagram exists', () => {
		const paths = sources
			.flatMap(labels)
			.map((lines) => lines.at(-1)!)
			.filter((line, index, all) => all.indexOf(line) === index)
			.filter((line) => /^[\w-]+(?:[./][\w.-]+)+$/.test(line) && !line.endsWith('.dev') && !/\d$/.test(line));
		expect(paths.length).toBeGreaterThan(10);
		expect(paths.filter((path) => !isThere(path))).toEqual([]);
	});

	test('every path in the text and in the module table exists', () => {
		const prose = page.replace(/```[\s\S]*?```/g, '');
		const inText = [...prose.matchAll(/`([^`]+\/[^`]+)`/g)].map((match) => match[1]!);
		const table = prose.split('| Module | Language | Needs |')[1]!.split('\n\n')[0]!;
		const modules = [...table.matchAll(/^\| `([^`]+)` \|/gm)].map((match) => match[1]!);
		expect(modules.length).toBe(8);
		expect([...inText, ...modules].filter((path) => !isThere(path))).toEqual([]);
	});

	test('the table counts the ports and the proof projects that exist', () => {
		const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
		const folders = (path: string) =>
			readdirSync(join(benchmarks, path), { withFileTypes: true }).filter((entry) => entry.isDirectory()).length;
		const lower = page.toLowerCase();
		expect(lower).toContain(`"${words[folders('substrate/ports')]} ports<br/>ports"`);
		expect(lower).toContain(`${words[folders('antt-probe/projects')]} small projects`);
		const script = readFileSync(join(benchmarks, 'antt-probe/run.sh'), 'utf8');
		expect(page).toContain(`${script.match(/(?:^|; )probe '/gm)!.length} exit codes`);
	});
});

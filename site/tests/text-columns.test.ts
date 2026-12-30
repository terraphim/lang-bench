/** The build step that groups the text of a page, so that wide screens can show it in columns. */
import { beforeAll, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { wrapText } from '../src/integrations/text-columns';
import { BUILD_TIMEOUT, SITE, build, htmlFiles } from './helpers';

const page = (body: string) =>
	`<!DOCTYPE html><html><body><p>Sidebar</p><div class="sl-markdown-content">${body}</div><p>Footer</p></body></html>`;
const flow = (body: string) => `<div class="lb-flow">${body}</div>`;

describe('wrapText', () => {
	const cases: [string, string, string][] = [
		[
			'groups the text between headings',
			'<p>a</p><ul><li>b</li></ul><h2>H</h2><p>c</p>',
			`${flow('<p>a</p><ul><li>b</li></ul>')}<h2>H</h2>${flow('<p>c</p>')}`,
		],
		[
			'leaves tables, charts and code outside',
			'<p>a</p><div class="lb-table-wrap"><table></table></div><p>b</p><figure class="lb-chart"></figure><div class="expressive-code"></div><p>c</p>',
			`${flow('<p>a</p>')}<div class="lb-table-wrap"><table></table></div>${flow('<p>b</p>')}<figure class="lb-chart"></figure><div class="expressive-code"></div>${flow('<p>c</p>')}`,
		],
		[
			'starts a new group at a list of rows',
			'<p>a</p><ul class="lb-entry-list"><li>b</li></ul><p>c</p>',
			`${flow('<p>a</p>')}${flow('<ul class="lb-entry-list"><li>b</li></ul><p>c</p>')}`,
		],
		[
			'goes into a section that holds a heading',
			'<section><h2>H</h2><p>a</p></section><p>b</p>',
			`<section><h2>H</h2>${flow('<p>a</p>')}</section>${flow('<p>b</p>')}`,
		],
		[
			'goes into the containers of a page without a heading',
			'<div class="lb-page"><div class="lb-prose"><p>a</p></div><ul class="lb-entry-list"><li>b</li></ul></div>',
			`<div class="lb-page"><div class="lb-prose">${flow('<p>a</p>')}</div>${flow('<ul class="lb-entry-list"><li>b</li></ul>')}</div>`,
		],
		[
			'leaves an image that stands alone outside, and keeps an image in a sentence',
			'<p><img src="/a.png"></p><p>See <img src="/b.png"></p>',
			`<p><img src="/a.png"></p>${flow('<p>See <img src="/b.png"></p>')}`,
		],
		['adds nothing to a page without text', '<h2>H</h2><script>run()</script>', '<h2>H</h2><script>run()</script>'],
	];
	for (const [name, body, expected] of cases) {
		test(name, () => expect(wrapText(page(body))).toBe(page(expected)));
	}

	test('returns a page without content as it is', () => {
		const html = '<!DOCTYPE html><html><body><p>Moved</p></body></html>';
		expect(wrapText(html)).toBe(html);
	});
});

describe('the built site', () => {
	const pages: { file: string; html: string }[] = [];
	beforeAll(async () => {
		const result = await build(SITE);
		expect(result.code, result.all).toBe(0);
		// The error page has two short lines, so it keeps the narrow column.
		for (const file of htmlFiles(join(SITE, 'dist')).filter((name) => !name.endsWith('/404.html'))) {
			pages.push({ file, html: readFileSync(file, 'utf8') });
		}
	}, BUILD_TIMEOUT);

	/** The number of elements that match, read by the HTML parser of Bun. */
	function count(html: string, selector: string): number {
		let found = 0;
		new HTMLRewriter().on(selector, { element: () => void found++ }).transform(html);
		return found;
	}

	test('groups the text of every page that has content', () => {
		const withContent = pages.filter(({ html }) => count(html, '.sl-markdown-content > *') > 0);
		expect(withContent.length).toBeGreaterThan(20);
		const without = withContent.filter(({ html }) => count(html, '.lb-flow') === 0);
		expect(without.map(({ file }) => file)).toEqual([]);
	});

	test('puts only text, lists and diagrams into a group', () => {
		const inside = [
			...['h2', 'h3', 'h4', 'table', '.lb-chart', '.expressive-code'],
			...['section', 'div.lb-page', 'div.lb-prose', '.lb-flow'],
		];
		for (const { file, html } of pages) {
			const found = inside.filter((selector) => count(html, `.lb-flow ${selector}`) > 0);
			expect(found, file).toEqual([]);
		}
	});
});

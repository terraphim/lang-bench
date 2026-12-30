/** The HTML to Markdown converter, and the check on the built site. */
import { afterAll, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkLlmsMarkdown } from '../scripts/check-llms-md';
import { htmlToMarkdown, writeMarkdownPages } from '../src/integrations/markdown-pages';

const PAGE_URL = 'https://lang-bench.dev/posts/a/';
const page = (body: string) =>
	`<!DOCTYPE html><html><head><style>p{}</style></head><body><nav>Sidebar</nav><main><h1>Title</h1>${body}</main></body></html>`;
const convert = (body: string) => htmlToMarkdown(page(body), PAGE_URL);

describe('htmlToMarkdown', () => {
	test('keeps the title and drops the chrome and the noise', async () => {
		const markdown = await convert(
			'<h2 id="x">Part</h2><a class="sl-anchor-link" href="#x"><span class="sr-only">Section titled</span></a>' +
				'<script>run()</script><svg><title>icon</title></svg><span aria-hidden="true">axis</span>' +
				'<!-- comment --><button>Copy</button><footer>Edit</footer>',
		);
		expect(markdown).toBe('# Title\n\n## Part\n');
	});

	test('keeps lists, quotes and absolute links', async () => {
		const markdown = await convert(
			'<ul><li><a href="/method/">Method</a></li><li><a href="#x">Here</a></li></ul><blockquote><p>Said.</p></blockquote>',
		);
		expect(markdown).toContain('- [Method](https://lang-bench.dev/method/)');
		expect(markdown).toContain('- [Here](https://lang-bench.dev/posts/a/#x)');
		expect(markdown).toContain('> Said.');
	});

	test('joins the lines of a highlighted code block', async () => {
		const markdown = await convert(
			'<p>Start:</p><div class="expressive-code"><figure><figcaption><span></span></figcaption><pre data-language="sh"><code><div class="ec-line"><div class="code"><span>cd a</span></div></div>' +
				'<div class="ec-line"><div class="code">\n</div></div><div class="ec-line"><div class="code"><span>  make</span></div></div></code></pre>' +
				'<div class="copy"><button data-code="x">Copy</button></div></figure></div>',
		);
		expect(markdown).toBe('# Title\n\nStart:\n\n```sh\ncd a\n\n  make\n```\n');
	});

	test('writes a table with its caption above it', async () => {
		const markdown = await convert(
			'<table><caption>Lower is faster.</caption><thead><tr><th>Workload</th><th>V</th></tr></thead>' +
				'<tbody><tr><th scope="row">a|b</th><td>0.90</td></tr></tbody></table>',
		);
		expect(markdown).toContain('Lower is faster.\n\n| Workload | V    |');
		expect(markdown).toContain('| a\\|b     | 0.90 |');
	});

	test('keeps the values of a chart', async () => {
		const markdown = await convert(
			'<figure><figcaption>Blood</figcaption><dl><div><dt>aHash</dt><dd><span aria-hidden="true"></span><span> 0.74 </span></dd></div></dl></figure>',
		);
		expect(markdown).toContain('**Blood**');
		expect(markdown).toContain('- **aHash**: 0.74');
	});

	test('sets a verdict badge apart from its label', async () => {
		const markdown = await convert(
			'<p><span>Matcher</span> <span class="lb-verdict-badge"><svg></svg> <span>Cleared</span></span></p>',
		);
		expect(markdown).toContain('Matcher (Cleared)');
	});

	test('rejects a page without main content or a title', async () => {
		await expect(htmlToMarkdown('<p>No main</p>', PAGE_URL)).rejects.toThrow('no <main>');
		await expect(htmlToMarkdown('<main><p>No title</p></main>', PAGE_URL)).rejects.toThrow('no <h1>');
	});
});

describe('checkLlmsMarkdown', () => {
	const temporary: string[] = [];
	afterAll(() => {
		for (const dir of temporary) rmSync(dir, { recursive: true, force: true });
	});

	const LINKS = '- [Home](https://lang-bench.dev/index.md)\n- [A](https://lang-bench.dev/a/index.md)\n';

	/** A small built site. An override of undefined leaves that file out. */
	async function site(overrides: Record<string, string | undefined> = {}): Promise<string> {
		const dist = mkdtempSync(join(tmpdir(), 'llms-md-'));
		temporary.push(dist);
		const write = (name: string, content: string) => {
			mkdirSync(dirname(join(dist, name)), { recursive: true });
			writeFileSync(join(dist, name), content);
		};
		for (const name of ['index.html', 'a/index.html', '404.html']) write(name, page('<p>Text</p>'));
		await writeMarkdownPages(dist);
		rmSync(join(dist, '404.md'), { force: true });
		write('llms.txt', LINKS);
		for (const [name, content] of Object.entries(overrides)) {
			if (content === undefined) rmSync(join(dist, name));
			else write(name, content);
		}
		return dist;
	}

	test('passes a complete site, and ignores .md files on other hosts', async () => {
		const dist = await site({ 'llms.txt': `${LINKS}[x](https://github.com/o/r/README.md)\n` });
		expect(await checkLlmsMarkdown(dist)).toEqual([]);
	});

	const cases: [string, Record<string, string | undefined>, string][] = [
		['a missing twin', { 'a/index.md': undefined }, 'a/index.html has no a/index.md'],
		['an empty file', { 'a/index.md': '\n' }, 'a/index.md is empty'],
		['a doctype', { 'a/index.md': '<!DOCTYPE html>' }, 'a/index.md contains raw HTML'],
		['an html tag', { 'a/index.md': '<HTML lang="en">' }, 'a/index.md contains raw HTML'],
		['an unlinked file', { 'llms.txt': LINKS.split('\n')[0]! }, 'llms.txt does not link a/index.md'],
		[
			'a dead link',
			{ 'llms.txt': `${LINKS}[b](https://lang-bench.dev/b.md)` },
			'llms.txt links b.md, which does not exist',
		],
		['no llms.txt', { 'llms.txt': undefined }, 'llms.txt is missing'],
	];
	for (const [name, overrides, problem] of cases) {
		test(`reports ${name}`, async () => {
			expect(await checkLlmsMarkdown(await site(overrides))).toContain(problem);
		});
	}

	test('the script exits non-zero on a problem', async () => {
		const script = join(import.meta.dir, '../scripts/check-llms-md.ts');
		const dist = await site({ 'a/index.md': undefined });
		expect(Bun.spawnSync([process.execPath, script, dist]).exitCode).toBe(1);
		expect(Bun.spawnSync([process.execPath, script, await site()]).exitCode).toBe(0);
	});
});

/**
 * Puts each run of text of a built page into its own element, so that theme.css
 * can set it in two columns on a wide screen. One flow for the whole page, with
 * headings that span its columns, does not work: WebKit then shows text of a
 * later section a second time.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import type { Element, Nodes } from 'hast';
import rehypeParse from 'rehype-parse';
import { unified } from 'unified';
import { htmlPages } from './markdown-pages';

const parser = unified().use(rehypeParse);

const HEADINGS = ['h2', 'h3', 'h4'];
const FULL_WIDTH = [
	'sl-heading-wrapper',
	'expressive-code',
	'lb-table-wrap',
	'lb-chart',
	'lb-sources',
	'lb-warning',
];
/** Lists of rows. The text before them stands above both columns, so that the rows line up. */
const ROWS = ['lb-rows', 'lb-entry-list', 'lb-language-list'];
/** Elements that only hold other blocks. As one block of a run they would never break. */
const CONTAINERS = ['lb-page', 'lb-prose', 'lb-section'];
const NO_TEXT = ['script', 'style', 'link', 'template'];

const elements = (node: Nodes): Element[] =>
	('children' in node ? (node.children as Nodes[]) : []).filter(
		(child): child is Element => child.type === 'element',
	);

const has = (node: Element, names: string[]) =>
	Array.isArray(node.properties.className) &&
	node.properties.className.some((name) => names.includes(String(name)));

function find(node: Nodes, match: (node: Element) => boolean): Element | undefined {
	for (const child of elements(node)) {
		const found = match(child) ? child : find(child, match);
		if (found) return found;
	}
}

/** An image that stands alone in a paragraph is a figure. */
const isFigure = (node: Element) =>
	node.tagName === 'p' && node.children.length === 1 && elements(node)[0]?.tagName === 'img';

const isFullWidth = (node: Element) =>
	HEADINGS.includes(node.tagName) || has(node, FULL_WIDTH) || isFigure(node);

const isContainer = (node: Element) =>
	['section', 'div'].includes(node.tagName) &&
	(has(node, CONTAINERS) || find(node, isFullWidth) !== undefined);

/** The page with `<div class="lb-flow">` around each run of text. Nothing else changes. */
export function wrapText(html: string): string {
	const content = find(parser.parse(html), (node) => has(node, ['sl-markdown-content']));
	if (!content) return html;
	const runs: { start: number; end: number }[] = [];

	const visit = (parent: Element) => {
		let run: Element[] = [];
		const close = () => {
			const start = run[0]?.position?.start.offset;
			const end = run.at(-1)?.position?.end.offset;
			if (start !== undefined && end !== undefined) runs.push({ start, end });
			run = [];
		};
		for (const child of elements(parent)) {
			if (NO_TEXT.includes(child.tagName) || isFullWidth(child)) {
				close();
			} else if (isContainer(child)) {
				close();
				visit(child);
			} else {
				if (has(child, ROWS)) close();
				run.push(child);
			}
		}
		close();
	};
	visit(content);

	let result = '';
	let last = 0;
	for (const { start, end } of runs) {
		result += `${html.slice(last, start)}<div class="lb-flow">${html.slice(start, end)}</div>`;
		last = end;
	}
	return result + html.slice(last);
}

export default function textColumns(): AstroIntegration {
	return {
		name: 'text-columns',
		hooks: {
			'astro:build:done': async ({ dir, logger }) => {
				const dist = fileURLToPath(dir);
				const pages = await htmlPages(dist);
				for (const page of pages) {
					const file = join(dist, page);
					await writeFile(file, wrapText(await readFile(file, 'utf8')), 'utf8');
				}
				logger.info(`put the text of ${pages.length} pages into columns`);
			},
		},
	};
}

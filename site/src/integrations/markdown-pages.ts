/**
 * Writes a Markdown twin beside every built HTML page. This runs under Node
 * inside `astro build`, so it must not use Bun APIs.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import type { Element, ElementContent, Nodes, Root } from 'hast';
import rehypeParse from 'rehype-parse';
import rehypeRemark from 'rehype-remark';
import remarkGfm from 'remark-gfm';
import remarkStringify from 'remark-stringify';
import { unified } from 'unified';
import { SITE_URL } from '../data/repo';

/** The HTML files of a built site that must have a Markdown twin, relative to it. */
export async function htmlPages(dist: string): Promise<string[]> {
	const names = await readdir(dist, { recursive: true });
	return names
		.map((name) => name.split(sep).join('/'))
		.filter((name) => name.endsWith('.html') && name !== '404.html')
		.sort();
}

export const markdownFile = (htmlFile: string) => htmlFile.replace(/\.html$/, '.md');

const element = (tagName: string, children: ElementContent[]): Element => ({
	type: 'element',
	tagName,
	properties: {},
	children,
});
const text = (value: string): ElementContent => ({ type: 'text', value });

const classes = (node: Element) =>
	Array.isArray(node.properties.className) ? node.properties.className.map(String) : [];

function elements(node: Nodes): Element[] {
	const children: Nodes[] = 'children' in node ? node.children : [];
	return children.filter((child): child is Element => child.type === 'element');
}

function find(node: Nodes, match: (node: Element) => boolean): Element | undefined {
	for (const child of elements(node)) {
		const found = match(child) ? child : find(child, match);
		if (found) return found;
	}
}

function textOf(node: Nodes): string {
	if (node.type === 'text') return node.value;
	return 'children' in node ? node.children.map(textOf).join('') : '';
}

/** Page furniture, and decoration that only makes sense on screen. */
function isNoise(node: Element): boolean {
	const names = classes(node);
	return (
		['script', 'style', 'svg', 'link', 'button', 'footer', 'nav'].includes(node.tagName) ||
		node.properties.ariaHidden === 'true' ||
		Boolean(node.properties.hidden) ||
		names.includes('sl-anchor-link') ||
		names.includes('sr-only') ||
		names.includes('copy')
	);
}

/** Expressive Code puts each line in its own element, with no newline between them. */
function codeBlock(pre: Element): Element {
	const lines: string[] = [];
	const collect = (node: Element) => {
		if (classes(node).includes('ec-line')) lines.push(textOf(node).replace(/\n$/, ''));
		else elements(node).forEach(collect);
	};
	collect(pre);
	if (lines.length === 0) return pre;
	const language = pre.properties.dataLanguage;
	const code = element('code', [text(lines.join('\n'))]);
	if (typeof language === 'string') code.properties.className = [`language-${language}`];
	return element('pre', [code]);
}

/**
 * Rewrites one element for Markdown, which has no captions, definition lists or
 * figures. Returns the nodes that take its place.
 */
function simplify(node: Element, pageUrl: string): ElementContent[] {
	if (isNoise(node)) return [];
	const names = classes(node);
	if (node.tagName === 'pre') return [codeBlock(node)];
	// A drawing becomes its Mermaid source again, below its title.
	if (names.includes('lb-diagram')) {
		const code = element('code', [text(String(node.properties.dataMermaid))]);
		code.properties.className = ['language-mermaid'];
		return [element('pre', [code])];
	}
	for (const name of ['href', 'src'] as const) {
		const value = node.properties[name];
		if (typeof value === 'string') node.properties[name] = new URL(value, pageUrl).href;
	}
	node.children = node.children.flatMap((child) => {
		if (child.type === 'comment') return [];
		return child.type === 'element' ? simplify(child, pageUrl) : [child];
	});
	if (node.tagName === 'table') {
		const caption = elements(node).find((child) => child.tagName === 'caption');
		if (caption) {
			node.children = node.children.filter((child) => child !== caption);
			return [element('p', caption.children), node];
		}
	}
	// A list of terms becomes a bullet list: "term: value". Charts and fact boxes use it.
	if (node.tagName === 'dl') {
		const items: Element[] = [];
		const visit = (parent: Element) => {
			for (const child of elements(parent)) {
				if (child.tagName === 'dt') {
					items.push(element('li', [element('strong', child.children), text(': ')]));
				} else if (child.tagName === 'dd') {
					items.at(-1)?.children.push(...child.children);
				} else {
					visit(child);
				}
			}
		};
		visit(node);
		return [element('ul', items)];
	}
	// Without brackets, a badge reads as part of the label before it.
	if (names.includes('lb-verdict-badge')) return [text(`(${textOf(node).trim()})`)];
	// A code frame without a file name has an empty caption.
	if (node.tagName === 'figcaption') {
		return textOf(node).trim() ? [element('p', [element('strong', node.children)])] : [];
	}
	return [node];
}

const parser = unified().use(rehypeParse);
const writer = unified()
	.use(rehypeRemark)
	.use(remarkGfm)
	.use(remarkStringify, { bullet: '-', rule: '-' });

/** The title and main content of one built page as Markdown. */
export async function htmlToMarkdown(html: string, pageUrl: string): Promise<string> {
	const main = find(parser.parse(html), (node) => node.tagName === 'main');
	if (!main) throw new Error(`${pageUrl}: the page has no <main> element`);
	const root: Root = { type: 'root', children: simplify(main, pageUrl) };
	if (!find(root, (node) => node.tagName === 'h1')) {
		throw new Error(`${pageUrl}: the page has no <h1> title`);
	}
	const markdown = writer.stringify(await writer.run(root)).trim();
	if (!markdown) throw new Error(`${pageUrl}: the Markdown is empty`);
	return `${markdown}\n`;
}

/** Writes the twin of every page and returns how many it wrote. */
export async function writeMarkdownPages(dist: string): Promise<number> {
	const pages = await htmlPages(dist);
	for (const page of pages) {
		const url = new URL(page.replace(/index\.html$/, ''), `${SITE_URL}/`).href;
		const markdown = await htmlToMarkdown(await readFile(join(dist, page), 'utf8'), url);
		await writeFile(join(dist, markdownFile(page)), markdown, 'utf8');
	}
	return pages.length;
}

export default function markdownPages(): AstroIntegration {
	return {
		name: 'markdown-pages',
		hooks: {
			'astro:build:done': async ({ dir, logger }) => {
				const count = await writeMarkdownPages(fileURLToPath(dir));
				logger.info(`wrote ${count} Markdown pages`);
			},
		},
	};
}

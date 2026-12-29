/**
 * Draws the Mermaid blocks of Markdown pages as SVG while the site builds. The
 * reader needs no script, and the Markdown copy of a page keeps the source.
 */
import type { AstroIntegration } from 'astro';
import { renderMermaidSVG } from 'beautiful-mermaid';

interface HastNode {
	type: string;
	tagName?: string;
	properties?: Record<string, unknown>;
	children?: HastNode[];
}

interface Visitor {
	textContent(node: HastNode): string;
}

const escape = (value: string) =>
	value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The title stands in the source as "%% title: ...", because GitHub ignores comments. */
export function diagramTitle(source: string): string {
	const title = source.match(/^\s*%% title: (.+)$/m)?.[1]?.trim();
	if (!title) throw new Error(`a diagram has no "%% title:" line:\n${source}`);
	return title;
}

/** The library draws lines over the title of a group. A title that comes last stays readable. */
function groupTitlesLast(svg: string): string {
	const titles: string[] = [];
	const rest = svg.replace(
		/(<g class="subgraph"[^>]*>[\s\S]*?)(<text [\s\S]*?<\/text>)/g,
		(_match, before: string, text: string) => {
			titles.push(text.replace('<text ', '<text class="lb-group-title" '));
			return before;
		},
	);
	return rest.replace(/<\/svg>\s*$/, `${titles.join('')}</svg>`);
}

/** A wide drawing may shrink to 88% of its size. Smaller text is hard to read, so then it scrolls. */
function shrinkALittle(svg: string): string {
	const width = Number(svg.match(/^<svg [^>]*? width="([\d.]+)"/)?.[1]);
	if (!(width > 0)) throw new Error('the drawing has no width');
	return svg.replace(/^<svg /, `<svg style="min-width:${Math.floor(width * 0.88)}px" `);
}

/** One diagram as HTML. The id keeps its arrowheads apart from those of other diagrams. */
export function diagramHtml(source: string, id: string): string {
	const title = diagramTitle(source);
	const drawn = renderMermaidSVG(source, {
		font: 'Inter Variable',
		transparent: true,
		padding: 8,
		nodeSpacing: 20,
		layerSpacing: 34,
	});
	// The library adds a style element that loads a font from another host. theme.css has the styles.
	const named = drawn
		.replace(/<style>[\s\S]*?<\/style>/, '')
		.replace(/^<svg ([^>]*?) style="[^"]*"/, '<svg $1')
		.replace(/^<svg /, `<svg role="img" aria-label="${escape(title)}" `)
		.replace(/\bid="arrowhead/g, `id="${id}-arrowhead`)
		.replace(/url\(#arrowhead/g, `url(#${id}-arrowhead`);
	const svg = groupTitlesLast(shrinkALittle(named));
	if (/<style|https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(svg)) {
		throw new Error(`the drawing "${title}" holds a style element or an outside address`);
	}
	return (
		`<figure class="lb-diagram" data-mermaid="${escape(source)}">` +
		`<div class="lb-diagram-view" tabindex="0" role="region" aria-label="Diagram: ${escape(title)}">${svg}</div>` +
		`<figcaption>${escape(title)}</figcaption></figure>`
	);
}

const isMermaid = (node: HastNode) =>
	(node.children ?? []).some((child) => {
		const name = child.properties?.className ?? child.properties?.class;
		return child.tagName === 'code' && String(name).includes('language-mermaid');
	});

let drawn = 0;
const drawMermaid = {
	name: 'lang-bench-diagrams',
	element: {
		filter: ['pre'],
		visit(node: HastNode, ctx: Visitor) {
			if (!isMermaid(node)) return;
			drawn += 1;
			return { type: 'raw', value: diagramHtml(ctx.textContent(node).trim(), `d${drawn}`) };
		},
	},
};

export default function diagrams(): AstroIntegration {
	return {
		name: 'diagrams',
		hooks: {
			'astro:config:setup': ({ config }) => {
				const options = config.markdown.processor.options as { hastPlugins?: unknown[] };
				if (!Array.isArray(options.hastPlugins)) {
					throw new Error('the Markdown processor takes no plugin, so diagrams stay code');
				}
				options.hastPlugins.push(drawMermaid);
			},
		},
	};
}

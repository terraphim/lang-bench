import type { AstroIntegration } from 'astro';

interface HastNode {
	type: string;
	tagName?: string;
	children?: HastNode[];
}

interface Visitor {
	textContent(node: HastNode): string;
	setProperty(node: HastNode, name: string, value: string): void;
}

/** A cell with more characters than this needs several lines on a phone. */
const LONG = 18;

/** A cell that holds figures, for example "0.42", "13.18 s", "1.36 / 1.33", "66 of 85" or "1.83 (packed 0.94)". */
const FIGURES =
	/^[~<>+-]?\d[\d.,]*(\s?(x|%|ms|s|min|MB|GB|KB))?(\s(\/|to|of)\s\d[\d.,]*(\s?(x|%|ms|s))?)?(\s\([^)]+\))?$/;

const find = (node: HastNode, tag: string): HastNode[] =>
	(node.children ?? []).flatMap((child) => [
		...(child.tagName === tag ? [child] : []),
		...find(child, tag),
	]);

/** Marks the columns of figures and of long text. The first column names the row, so it stays narrow. */
const markColumns = {
	name: 'lang-bench-columns',
	element: {
		filter: ['table'],
		visit(node: HastNode, ctx: Visitor) {
			const rows = find(node, 'tr').map((row) =>
				(row.children ?? []).filter((cell) => cell.type === 'element'),
			);
			for (let index = 1; index < rows[0]!.length; index += 1) {
				const cells = rows.flatMap((row) => row[index] ?? []);
				const texts = cells.map((cell) => ctx.textContent(cell).trim());
				const figures = texts.slice(1).filter(Boolean);
				const kind =
					figures.length > 0 && figures.every((value) => FIGURES.test(value))
						? 'lb-figures'
						: texts.some((value) => value.length > LONG)
							? 'lb-long'
							: undefined;
				if (!kind) continue;
				cells.forEach((cell, row) => {
					// A figure with a note in brackets takes more than one line.
					const note = kind === 'lb-figures' && texts[row]!.includes('(');
					ctx.setProperty(cell, 'class', note ? 'lb-figures lb-note' : kind);
				});
			}
		},
	},
};

/** Puts a Markdown table into the scroll region that the tables of the components have. */
const scrollTables = {
	name: 'lang-bench-scroll-tables',
	element: {
		filter: ['table'],
		visit(node: HastNode, ctx: Visitor) {
			const columns = find(node, 'th')
				.map((cell) => ctx.textContent(cell).trim())
				.filter(Boolean);
			return {
				type: 'element',
				tagName: 'div',
				properties: {
					class: 'lb-table-wrap lb-post-table',
					tabindex: '0',
					role: 'region',
					'aria-label': `Table: ${columns.join(', ')}`,
				},
				children: [node],
			};
		},
	},
};

export default function markdownTables(): AstroIntegration {
	return {
		name: 'markdown-tables',
		hooks: {
			'astro:config:setup': ({ config }) => {
				const options = config.markdown.processor.options as { hastPlugins?: unknown[] };
				if (!Array.isArray(options.hastPlugins)) {
					throw new Error('the Markdown processor takes no plugin, so post tables cannot scroll');
				}
				// The second plugin replaces the table, so the marks come first.
				options.hastPlugins.push(markColumns, scrollTables);
			},
		},
	};
}

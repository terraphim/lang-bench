import type { APIRoute } from 'astro';
import { LANGUAGES, LANGUAGE_ORDER } from '../data/languages';
import { ALL_PAGES } from '../data/pages';
import { REPO_URL, SITE_URL } from '../data/repo';
import { verdictsForLanguage, workloadLabel } from '../data/site';
import { VERDICT_LABELS } from '../data/types';

const verdicts = LANGUAGE_ORDER.flatMap((slug) =>
	verdictsForLanguage(slug).map(
		(verdict) =>
			`- ${LANGUAGES[slug].name}, ${workloadLabel(verdict.workload)}: ${VERDICT_LABELS[verdict.verdict]}. ${verdict.reason}`,
	),
);

const text = `# lang-bench

> Bit-exact language benchmarks against a Rust reference. A port gets a timing only when its output matches Rust, bit for bit.

A ratio below 1.00 means the port ran faster than our Rust reference code, not that the language beat Rust.
Do not compare the macOS session with the Linux sessions.
A benched port has no timing for that workload in the results tables, the charts and the data file.
Posts are dated records. They keep the default-seed timings of the Goose B+ tree, below a correction notice.

## Verdicts

${verdicts.join('\n')}

## Pages

Each link is the Markdown version of a page. Without index.md, the same address is the HTML page.

${ALL_PAGES.map((page) => `- [${page.label}](${SITE_URL}${page.path}index.md): ${page.description}`).join('\n')}

## Data

- [substrate.json](${SITE_URL}/data/substrate.json): every published table and verdict as JSON.
- [RSS feed](${SITE_URL}/rss.xml): posts and corrections.
- [Repository](${REPO_URL}): benchmark code, raw session files and this site.
`;

export const GET: APIRoute = () =>
	new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

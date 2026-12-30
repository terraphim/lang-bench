/**
 * Fails when a built page has no Markdown twin, or when llms.txt and the twins
 * disagree. Run it after the build: bun scripts/check-llms-md.ts [dist]
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { SITE_URL } from '../src/data/repo';
import { htmlPages, markdownFile } from '../src/integrations/markdown-pages';

/** Every problem in one built site. An empty list means that it passes. */
export async function checkLlmsMarkdown(dist: string): Promise<string[]> {
	const problems: string[] = [];
	const pages = await htmlPages(dist);
	if (pages.length === 0) problems.push(`no HTML pages in ${dist}`);
	for (const page of pages) {
		if (!existsSync(join(dist, markdownFile(page)))) {
			problems.push(`${page} has no ${markdownFile(page)}`);
		}
	}

	const index = join(dist, 'llms.txt');
	if (!existsSync(index)) return [...problems, 'llms.txt is missing'];
	// Only links to this site count. A .md file on GitHub is not ours to check.
	const linked = new Set(
		[...readFileSync(index, 'utf8').matchAll(/\]\(([^)\s#?]+\.md)(?:[#?][^)\s]*)?\)/g)]
			.map((match) => match[1]!)
			.filter((url) => url.startsWith(`${SITE_URL}/`))
			.map((url) => url.slice(SITE_URL.length + 1)),
	);

	const files = readdirSync(dist, { recursive: true, encoding: 'utf8' })
		.map((name) => name.split(sep).join('/'))
		.filter((name) => name.endsWith('.md'))
		.sort();
	for (const file of files) {
		const content = readFileSync(join(dist, file), 'utf8');
		if (!content.trim()) problems.push(`${file} is empty`);
		if (/<!doctype|<html/i.test(content)) problems.push(`${file} contains raw HTML`);
		if (!linked.has(file)) problems.push(`llms.txt does not link ${file}`);
	}
	for (const file of linked) {
		if (!files.includes(file)) problems.push(`llms.txt links ${file}, which does not exist`);
	}
	return problems;
}

if (import.meta.main) {
	const dist = resolve(process.argv[2] ?? join(import.meta.dir, '../dist'));
	const problems = await checkLlmsMarkdown(dist);
	if (problems.length > 0) {
		console.error(problems.join('\n'));
		process.exit(1);
	}
	console.log(`llms.txt links a Markdown file for each of ${(await htmlPages(dist)).length} pages`);
}

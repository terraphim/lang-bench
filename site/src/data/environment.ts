/**
 * Reads the host facts and the version table from ENVIRONMENT.md, so that the
 * page cannot differ from the document. A changed document layout stops the build.
 */
import markdown from '../../../benchmarks/substrate/ENVIRONMENT.md?raw';

export interface ToolVersion {
	language: string;
	version: string;
	notes: string;
}

function section(heading: string): string[] {
	const lines = markdown.split('\n');
	const start = lines.indexOf(`## ${heading}`);
	if (start === -1) throw new Error(`ENVIRONMENT.md has no section "${heading}"`);
	const end = lines.findIndex((line, index) => index > start && line.startsWith('## '));
	return lines.slice(start + 1, end === -1 ? undefined : end);
}

function hostFact(start: string): string {
	const line = section('Timing host used for the published Linux sessions').find((item) =>
		item.startsWith(`- ${start}`),
	);
	if (!line) throw new Error(`ENVIRONMENT.md has no host line that starts with "${start}"`);
	return line.slice(2);
}

export const HOST_FACTS: readonly string[] = [
	hostFact('Intel'),
	hostFact('Every benchmark process pinned'),
];

function versionTable(): ToolVersion[] {
	const [header, , ...rows] = section('Toolchain versions')
		.filter((line) => line.startsWith('|'))
		.map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()));
	if (header?.join() !== 'Language,Version and revision,Notes' || rows.length === 0) {
		throw new Error('ENVIRONMENT.md: the version table is missing or has other columns');
	}
	return rows
		.map(([language, version, notes]) => {
			if (!language || !version || !notes) throw new Error('ENVIRONMENT.md: incomplete version row');
			return { language, version, notes };
		})
		.sort((a, b) => a.language.localeCompare(b.language, 'en-GB'));
}

export const TOOL_VERSIONS: readonly ToolVersion[] = versionTable();

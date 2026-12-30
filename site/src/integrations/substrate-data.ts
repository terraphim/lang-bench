import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { SESSIONS } from '../data/sessions';
import { checkRepairedPrograms } from '../data/programs';
import { checkOutputs, checkVerdicts, parseSession, publish, summarise } from '../data/summarise';
import type { BenchmarkSession } from '../data/summarise';
import { PORTS, VERDICTS } from '../data/verdicts';
import type { SessionTable, SiteData } from '../data/types';

function rawDirectory(siteRoot: string): string {
	return resolve(siteRoot, '../benchmarks/substrate/results/raw');
}

function outputFile(siteRoot: string): string {
	return resolve(siteRoot, 'src/generated/substrate.json');
}

/** Read, check and publish every raw session below the site repository. */
export async function buildSubstrateData(siteRoot: string): Promise<SiteData> {
	const rawDir = rawDirectory(siteRoot);
	const entries = await readdir(rawDir);
	const jsonFiles = entries.filter((entry) => entry.endsWith('.json')).sort();
	if (jsonFiles.length === 0) {
		throw new Error(`no raw session files found in ${rawDir}`);
	}
	for (const id of Object.keys(SESSIONS)) {
		if (!jsonFiles.includes(`${id}.json`)) {
			throw new Error(`raw file ${id}.json is missing, but src/data/sessions.ts lists the session`);
		}
	}
	checkVerdicts(VERDICTS, PORTS, jsonFiles, SESSIONS);

	const parsed: BenchmarkSession[] = [];
	const sessions: SessionTable[] = [];
	for (const file of jsonFiles) {
		const id = basename(file, '.json');
		const info = SESSIONS[id];
		if (!info) {
			throw new Error(`raw file ${file} is not in the session list. Add it in src/data/sessions.ts.`);
		}
		const text = await readFile(join(rawDir, file), 'utf8');
		const session = parseSession(id, text);
		checkOutputs(session, PORTS, VERDICTS, info);
		parsed.push(session);
		const summary = summarise(session);
		sessions.push(
			publish({
				id,
				title: info.title,
				platform: info.platform,
				session,
				summary,
				ports: PORTS,
				verdicts: VERDICTS,
				benched: info.benched,
			}),
		);
	}
	checkRepairedPrograms(parsed, PORTS, VERDICTS, SESSIONS);
	const platformOrder = { linux: 0, macos: 1 } as const;
	sessions.sort(
		(a, b) => platformOrder[a.platform] - platformOrder[b.platform] || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
	);
	return { sessions, verdicts: [...VERDICTS] };
}

/** Write substrate.json only after every check has passed. */
export async function writeSubstrateData(siteRoot: string): Promise<SiteData> {
	const output = outputFile(siteRoot);
	// A failed build must not leave an old generated file in place.
	await rm(output, { force: true });
	const data = await buildSubstrateData(siteRoot);
	await mkdir(resolve(output, '..'), { recursive: true });
	await writeFile(output, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
	return data;
}

export default function substrateData(): AstroIntegration {
	return {
		name: 'substrate-data',
		hooks: {
			'astro:config:setup': async ({ config }) => {
				await writeSubstrateData(fileURLToPath(config.root));
			},
		},
	};
}

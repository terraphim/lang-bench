import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'bun:test';
import {
	checkOutputs,
	checkVerdicts,
	parseSession,
	summarise,
	type BenchmarkSession,
} from '../src/data/summarise';
import { checkRepairedPrograms } from '../src/data/programs';
import { DEFAULT_SEED_OUTPUTS, SESSIONS, type SessionInfo } from '../src/data/sessions';
import { METRICS, type Verdict } from '../src/data/types';
import { PORTS, VERDICTS } from '../src/data/verdicts';
import { writeSubstrateData } from '../src/integrations/substrate-data';

const siteRoot = resolve(import.meta.dir, '..');
const repoRoot = resolve(siteRoot, '..');
const rawDir = resolve(repoRoot, 'benchmarks/substrate/results/raw');
const rawFiles = readdirSync(rawDir)
	.filter((entry) => entry.endsWith('.json'))
	.sort();

function readRaw(file: string): string {
	return readFileSync(resolve(rawDir, file), 'utf8');
}

function parseReal(file: string): BenchmarkSession {
	const id = file.replace(/\.json$/, '');
	return parseSession(id, readRaw(file));
}

function checkError(session: BenchmarkSession): string {
	try {
		checkOutputs(session, PORTS, VERDICTS, SESSIONS[session.id]);
	} catch (error) {
		return error instanceof Error ? error.message : String(error);
	}
	throw new Error('checkOutputs did not throw');
}

function expectValid(session: BenchmarkSession): void {
	expect(() => checkOutputs(session, PORTS, VERDICTS, SESSIONS[session.id])).not.toThrow();
}

function tableCells(line: string): string[] {
	return line
		.trim()
		.replace(/^\|/, '')
		.replace(/\|$/, '')
		.split('|')
		.map((cell) => cell.trim());
}

describe('equality with the Python reference summariser', () => {
	test('median ms and ratio match every Markdown cell at two decimals', () => {
		const output = execFileSync('python3', ['benchmarks/substrate/results/summarize.py'], {
			cwd: repoRoot,
			encoding: 'utf8',
		});
		const sections = output
			.split(/^### /m)
			.slice(1)
			.map((section) => `### ${section}`);
		expect(sections).toHaveLength(17);

		let rustCells = 0;
		let portCells = 0;
		for (const section of sections) {
			const lines = section.split('\n');
			const file = lines[0].replace(/^### /, '').trim();
			const session = parseReal(file);
			expectValid(session);
			const summary = summarise(session);
			const headerLine = lines.find((line) => line.startsWith('| Metric |'));
			expect(headerLine).toBeDefined();
			const ports = tableCells(headerLine as string).slice(2);
			expect(ports.length).toBeGreaterThan(0);
			const metricLines = lines.filter((line) => /^\| .+ \((?:ac|ahash|fxhash|bt)_/.test(line));
			expect(metricLines).toHaveLength(METRICS.length);
			for (const line of metricLines) {
				const cells = tableCells(line);
				const metricMatch = /\(([^)]+)\)/.exec(cells[0]);
				expect(metricMatch).not.toBeNull();
				const metric = metricMatch?.[1] as keyof typeof summary;
				const row = summary[metric];
				expect(row).toBeDefined();
				expect(row.rustMs.toFixed(2)).toBe(cells[1]);
				rustCells += 1;
				for (const [index, port] of ports.entries()) {
					const cell = cells[index + 2];
					const match = /^(\d+(?:\.\d+)?) \((\d+(?:\.\d+)?)x\)$/.exec(cell);
					expect(match, `${file} ${metric} ${port}`).not.toBeNull();
					if (!match) {
						throw new Error(`unparsed Markdown cell in ${file} ${metric} ${port}`);
					}
					const timing = row.ports[port];
					expect(timing, `${file} ${metric} ${port}`).toBeDefined();
					expect(timing.ms.toFixed(2)).toBe(match[1]);
					expect(timing.ratio.toFixed(2)).toBe(match[2]);
					portCells += 1;
				}
			}
		}
		expect(rustCells).toBe(8 * 17);
		expect(portCells).toBe(8 * (41 + 12 + 12));
	});
});

describe('published benched cells', () => {
	test('only the sessions with the repaired tree show Goose map timings', async () => {
		await writeSubstrateData(siteRoot);
		const generated = JSON.parse(readFileSync(resolve(siteRoot, 'src/generated/substrate.json'), 'utf8'));
		let benchedCells = 0;
		let gooseMapCells = 0;
		for (const session of generated.sessions) {
			for (const row of session.rows) {
				const metric = METRICS.find((candidate) => candidate.id === row.metric);
				expect(metric).toBeDefined();
				for (const cell of row.cells) {
					if (cell.benched) {
						benchedCells += 1;
						expect(Object.prototype.hasOwnProperty.call(cell, 'ms')).toBe(false);
						expect(Object.prototype.hasOwnProperty.call(cell, 'ratio')).toBe(false);
					}
					if ((cell.port === 'Goose' || cell.port === 'Goose-pure') && metric?.workload === 'map') {
						gooseMapCells += 1;
						const repaired = session.id.startsWith('interleave-goose-');
						expect(`${session.id} ${cell.benched}`).toBe(`${session.id} ${!repaired}`);
						expect(Object.prototype.hasOwnProperty.call(cell, 'ms')).toBe(repaired);
						expect(Object.prototype.hasOwnProperty.call(cell, 'ratio')).toBe(repaired);
					}
				}
			}
		}
		// Four map rows for both Goose builds, in seven sessions with the old tree and four with the new.
		expect(benchedCells).toBe(4 * 2 * 7);
		expect(gooseMapCells).toBe(4 * 2 * 11);
	});
});

describe('checkOutputs mutations', () => {
	function legacyRows(file = 'interleave-blood-session1.json'): Record<string, unknown>[] {
		return JSON.parse(readRaw(file)) as Record<string, unknown>[];
	}

	function changedLastDigit(value: string): string {
		const last = value.at(-1);
		expect(last).toMatch(/^\d$/);
		const replacement = last === '9' ? '8' : String(Number(last) + 1);
		return `${value.slice(0, -1)}${replacement}`;
	}

	function sessionFromRows(rows: Record<string, unknown>[]): BenchmarkSession {
		return parseSession('interleave-blood-session1', JSON.stringify(rows));
	}

	test('accepts the real legacy session', () => {
		expectValid(parseReal('interleave-blood-session1.json'));
	});

	test('throws when the last digit of a hash sink above 2^53 changes', () => {
		const rows = legacyRows();
		const large = '11301470468987156445';
		expect(BigInt(large) > 2n ** 53n).toBe(true);
		const row = rows.find((candidate) => String(candidate.hash_sink).startsWith(large));
		expect(row).toBeDefined();
		const parts = String(row?.hash_sink).split(':');
		parts[0] = changedLastDigit(parts[0]);
		expect(parts[0]).toBe('11301470468987156446');
		if (row) {
			row.hash_sink = parts.join(':');
		}
		const message = checkError(sessionFromRows(rows));
		expect(message).toContain('hash_sink');
		expect(message).toContain(parts[0]);
	});

	test('throws when the dense part of a Goose ac_hits value changes', () => {
		const rows = legacyRows();
		const row = rows.find((candidate) => candidate.lang === 'Goose');
		expect(row).toBeDefined();
		const parts = String(row?.ac_hits).split(':');
		expect(parts).toHaveLength(2);
		parts[0] = changedLastDigit(parts[0]);
		if (row) {
			row.ac_hits = parts.join(':');
		}
		expect(checkError(sessionFromRows(rows))).toContain('ac_hits');
	});

	test('throws when the packed part of a Goose ac_hits value changes', () => {
		const rows = legacyRows();
		const row = rows.find((candidate) => candidate.lang === 'Goose');
		expect(row).toBeDefined();
		const parts = String(row?.ac_hits).split(':');
		expect(parts).toHaveLength(2);
		parts[1] = changedLastDigit(parts[1]);
		if (row) {
			row.ac_hits = parts.join(':');
		}
		expect(checkError(sessionFromRows(rows))).toContain('ac_hits');
	});

	test('throws when one row is removed', () => {
		const rows = legacyRows();
		const index = rows.findIndex((candidate) => candidate.round === 0 && candidate.lang === 'Goose');
		expect(index).toBeGreaterThanOrEqual(0);
		rows.splice(index, 1);
		expect(checkError(sessionFromRows(rows))).toContain('missing from this round');
	});

	test('throws when one required metric is missing', () => {
		const rows = legacyRows();
		const row = rows.find((candidate) => candidate.lang === 'Goose');
		expect(row).toBeDefined();
		if (row) {
			delete row.ahash_ns;
		}
		const message = checkError(sessionFromRows(rows));
		expect(message).toContain('missing metric ahash_ns');
	});

	test('refuses a Goose bt_sink mismatch in a session with the repaired tree', () => {
		const session = parseReal('interleave-goose-session2.json');
		expectValid(session);
		const row = session.rows.find((candidate) => candidate.port === 'Goose')!;
		row.sinks.bt_sink = row.sinks.bt_sink!.map(changedLastDigit);
		expect(checkError(session)).toContain('port Goose, output bt_sink');
	});

	describe('a repaired port must run the program files that passed the other seeds', () => {
		const NEW = 'interleave-goose-session2';
		const check = (change: (session: BenchmarkSession) => void) => () => {
			const parsed = rawFiles.map(parseReal);
			change(parsed.find((session) => session.id === NEW)!);
			checkRepairedPrograms(parsed, PORTS, VERDICTS, SESSIONS);
		};

		test('accepts the published sessions', () => {
			expect(check(() => {})).not.toThrow();
		});

		test('refuses another map program, although every output still agrees', () => {
			const change = (session: BenchmarkSession) => {
				session.config!.programs!.Goose!['goose-btree'] = '0'.repeat(64);
				expectValid(session);
			};
			expect(check(change)).toThrow(`${NEW}.json: port Goose ran other program files`);
		});

		test('refuses a session without program hashes', () => {
			const change = (session: BenchmarkSession) => {
				session.config!.programs = undefined;
			};
			expect(check(change)).toThrow(`${NEW}.json: no program hashes for the repaired port Goose`);
		});

		test('refuses a session that has no hash for one of the programs it ran', () => {
			for (const port of ['Goose', 'Goose-pure']) {
				const data = JSON.parse(readRaw(`${NEW}.json`));
				delete data.config.programs[port]['goose-btree'];
				expect(() => parseSession(NEW, JSON.stringify(data))).toThrow(`port ${port} ran goose-`);
			}
		});

		test('refuses the timings of an old session under the new name', () => {
			const change = (session: BenchmarkSession) => {
				const old = parseReal('interleave-blood-session2.json');
				Object.assign(session, { rows: old.rows, config: old.config });
				expectValid(session);
			};
			expect(check(change)).toThrow('no program hashes');
		});
	});

	test('allows a bt_sink mismatch only because that session timed the old Goose tree', () => {
		const rows = legacyRows();
		const row = rows.find((candidate) => candidate.lang === 'Goose');
		expect(row).toBeDefined();
		const parts = String(row?.bt_sink).split(':');
		parts[0] = changedLastDigit(parts[0]);
		if (row) {
			row.bt_sink = parts.join(':');
		}
		expectValid(sessionFromRows(rows));
	});

	/** Changes one output in Rust and every port alike, so that they still agree. */
	function changeTogether(rows: Record<string, unknown>[], sink: string): void {
		for (const row of rows) {
			row[sink] = String(row[sink]).split(':').map(changedLastDigit).join(':');
		}
	}

	for (const sink of ['ac_hits', 'hash_sink', 'bt_sink']) {
		test(`throws when Rust and every port change ${sink} together`, () => {
			const oneRound = legacyRows();
			changeTogether(oneRound.filter((row) => row.round === 4), sink);
			const message = checkError(sessionFromRows(oneRound));
			expect(message).toContain(`round 4, port Rust, output ${sink}`);
			expect(message).toContain('reference value');

			const everyRound = legacyRows();
			changeTogether(everyRound, sink);
			expect(checkError(sessionFromRows(everyRound))).toContain(`port Rust, output ${sink}`);
		});
	}

	test('throws when every run of one port is missing', () => {
		for (const port of ['Blood', 'Goose', 'Goose-pure']) {
			const rows = legacyRows().filter((row) => row.lang !== port);
			expect(checkError(sessionFromRows(rows))).toContain(`port ${port}: the port is missing from this round`);
		}
	});

	test('throws when every Rust run is missing', () => {
		const rows = legacyRows().filter((row) => row.lang !== 'Rust');
		expect(checkError(sessionFromRows(rows))).toContain('the round has no Rust run');
	});

	test('throws when the first, a middle or the last round is missing', () => {
		for (const round of [0, 15, 30]) {
			const rows = legacyRows().filter((row) => row.round !== round);
			expect(checkError(sessionFromRows(rows))).toContain(`round ${round}: the round has no runs`);
		}
	});

	test('throws when a session has an extra round', () => {
		const rows = legacyRows();
		const extra = rows.filter((row) => row.round === 30).map((row) => ({ ...row, round: 31 }));
		expect(checkError(sessionFromRows([...rows, ...extra]))).toContain('found 32 rounds, expected 31');
	});

	test('throws when a known port is in the wrong session', () => {
		const rows = legacyRows();
		const extra = rows.filter((row) => row.lang === 'Blood').map((row) => ({ ...row, lang: 'V' }));
		expect(checkError(sessionFromRows([...rows, ...extra]))).toContain(
			'port V: the port is not expected in this session',
		);
	});
});

describe('schema version 1 object format', () => {
	function legacyToObjectText(text: string): string {
		const rows = JSON.parse(text) as Record<string, unknown>[];
		const replacements = new Map<string, string>();
		let serial = 0;
		const sinkArray = (value: unknown): string[] =>
			String(value)
				.split(':')
				.map((part) => {
					const token = `__sink_${serial}__`;
					serial += 1;
					replacements.set(token, part);
					return token;
				});
		const metricIds = [
			'ac_build_ns',
			'ac_scan_ns',
			'ac_packed_ns',
			'ahash_ns',
			'fxhash_ns',
			'bt_insert_ns',
			'bt_get_ns',
			'bt_remove_ns',
			'bt_iter_ns',
		];
		const convertedRows = rows.map((row) => {
			const metrics: Record<string, number> = {};
			for (const metric of metricIds) {
				if (metric in row) {
					metrics[metric] = Number(row[metric]);
				}
			}
			return {
				round: row.round,
				lang: row.lang,
				load1: row.load1,
				load1_after: row.load1_after ?? row.load1,
				metrics_ns: metrics,
				sinks: {
					ac_hits: sinkArray(row.ac_hits),
					hash_sink: sinkArray(row.hash_sink),
					bt_sink: sinkArray(row.bt_sink),
				},
			};
		});
		const payload = {
			schema_version: 1,
			config: {
				rounds: new Set(rows.map((row) => row.round)).size,
				shuffle_seed: 0,
				languages: [...new Set(rows.map((row) => String(row.lang)))],
				seed_env: {},
				commands: {},
			},
			environment: { platform: 'test', machine: 'test', python: 'test' },
			rows: convertedRows,
		};
		let converted = JSON.stringify(payload);
		for (const [token, literal] of replacements) {
			const quoted = `"${token}"`;
			expect(converted).toContain(quoted);
			converted = converted.replace(quoted, literal);
		}
		return converted;
	}

	test('keeps exact sink digits and catches a last-digit change', () => {
		const objectText = legacyToObjectText(readRaw('interleave-blood-session1.json'));
		expect(objectText).toContain('11301470468987156445');
		const session = parseSession('interleave-blood-session1', objectText);
		expect(session.legacy).toBe(false);
		expect(session.rows[0].sinks.hash_sink?.[0]).toBe('11301470468987156445');
		expectValid(session);

		const changed = objectText.replace('11301470468987156445', '11301470468987156446');
		expect(changed).not.toBe(objectText);
		const changedSession = parseSession('interleave-blood-session1', changed);
		expect(changedSession.rows[0].sinks.hash_sink?.[0]).toBe('11301470468987156446');
		const message = checkError(changedSession);
		expect(message).toContain('hash_sink');
		expect(message).toContain('11301470468987156446');
	});

	test('throws when the file declares other rounds or ports than the session list', () => {
		const objectText = legacyToObjectText(readRaw('interleave-blood-session1.json'));
		const cases = [
			['"rounds":31', '"rounds":32', 'the file declares 32 rounds'],
			['"rounds":31,', '', 'the file declares NaN rounds'],
			['"Goose-pure"', '"V"', 'rounds of Blood, Goose, V'],
		];
		for (const [from, to, expected] of cases) {
			// The config comes before the rows, so only the declaration changes.
			const changed = objectText.replace(from, to);
			expect(changed).not.toBe(objectText);
			expect(checkError(parseSession('interleave-blood-session1', changed))).toContain(expected);
		}
	});
});

describe('checkVerdicts', () => {
	const evidence = { label: 'evidence', url: 'https://example.invalid/evidence' };
	function verdict(overrides: Partial<Verdict>): Verdict {
		return {
			language: 'goose',
			workload: 'matcher',
			verdict: 'warming-up',
			reason: 'test verdict',
			evidence,
			extraSeedFiles: [],
			...overrides,
		};
	}

	// A described session, so that each test can change one part of it.
	const alternate: SessionInfo = {
		...SESSIONS['interleave-linux-session1']!,
		reference: { ac_hits: '1', hash_sink: '2:3', bt_sink: '4:5:6' },
	};
	const withAlternate = (session: SessionInfo) =>
		[[...rawFiles, 'other-seeds.json'], { ...SESSIONS, 'other-seeds': session }] as const;
	const cleared = verdict({ verdict: 'cleared', extraSeedFiles: ['other-seeds.json'] });

	test('accepts a cleared verdict when a session has other seeds and every port of the language', () => {
		expect(() => checkVerdicts([cleared], PORTS, ...withAlternate(alternate))).not.toThrow();
	});

	test('throws when a cleared verdict lists a session with the default seeds', () => {
		const defaults = rawFiles.filter((file) => !file.includes('-seeds-'));
		expect(defaults).toHaveLength(11);
		for (const file of defaults) {
			const wrong = verdict({ verdict: 'cleared', extraSeedFiles: [file] });
			expect(() => checkVerdicts([wrong], PORTS, rawFiles, SESSIONS)).toThrow('records the default seeds');
		}
	});

	test('throws when only another workload has other seeds', () => {
		const otherWorkload = {
			...alternate,
			reference: { ...alternate.reference, ac_hits: DEFAULT_SEED_OUTPUTS.ac_hits },
		};
		expect(() => checkVerdicts([cleared], PORTS, ...withAlternate(otherWorkload))).toThrow(
			'records the default seeds',
		);
	});

	test('throws when one port of the language has no run with other seeds', () => {
		const onlyPure = { ...alternate, ports: ['Goose-pure', 'V'] };
		expect(() => checkVerdicts([cleared], PORTS, ...withAlternate(onlyPure))).toThrow(
			'has no extra seed run of port Goose',
		);
	});

	test('throws when a listed file is not in the session list', () => {
		expect(() =>
			checkVerdicts([cleared], PORTS, [...rawFiles, 'other-seeds.json'], SESSIONS),
		).toThrow('not in the session list');
	});

	test('throws when two verdicts cover the same language and workload', () => {
		const first = verdict({});
		const second = verdict({});
		expect(() => checkVerdicts([first, second], PORTS, rawFiles, SESSIONS)).toThrow('two verdicts cover');
	});

	test('throws when a verdict names an unknown language', () => {
		const unknown = verdict({ language: 'unknown-language' });
		expect(() => checkVerdicts([unknown], PORTS, rawFiles, SESSIONS)).toThrow('unknown language');
	});

	test('throws when a cleared verdict has no extraSeedFiles', () => {
		const empty = verdict({ verdict: 'cleared', extraSeedFiles: [] });
		expect(() => checkVerdicts([empty], PORTS, rawFiles, SESSIONS)).toThrow('has no extraSeedFiles');
	});

	test('throws when a listed file does not exist', () => {
		const missing = verdict({ extraSeedFiles: ['not-a-real-raw-file.json'] });
		expect(() => checkVerdicts([missing], PORTS, rawFiles, SESSIONS)).toThrow('missing raw file');
	});
});

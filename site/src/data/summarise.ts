import {
	METRICS,
	type MetricId,
	type Port,
	type SessionTable,
	type Verdict,
	type WorkloadId,
} from './types';
import { DEFAULT_SEED_OUTPUTS, type BenchedCode, type SessionInfo } from './sessions';

export const SINKS = ['ac_hits', 'hash_sink', 'bt_sink'] as const;
export type SinkId = (typeof SINKS)[number];
export type TimingMetricId = MetricId | 'ac_packed_ns';

const TIMING_METRICS: readonly TimingMetricId[] = [...METRICS.map((metric) => metric.id), 'ac_packed_ns'];
const SINK_WORKLOADS: Record<SinkId, WorkloadId> = {
	ac_hits: 'matcher',
	hash_sink: 'hashing',
	bt_sink: 'map',
};
const U64_MAX = (1n << 64n) - 1n;
const NUMBER_TOKEN_KEY = '__substrateJsonNumber';

export interface BenchmarkRun {
	round: number;
	port: string;
	load1: number | null;
	metricsNs: Partial<Record<TimingMetricId, number>>;
	sinks: Partial<Record<SinkId, string[]>>;
}

export interface BenchmarkSession {
	id: string;
	legacy: boolean;
	rows: BenchmarkRun[];
	/** What a schema version 1 file says about itself. Legacy files have no such record. */
	config?: {
		rounds: number;
		ports: string[];
		/** SHA-256 of each program file, per port. Files before 29 December 2026 do not have it. */
		programs?: Record<string, Record<string, string>>;
	};
}

export interface PortTiming {
	ms: number;
	ratio: number;
}

export interface MetricSummary {
	rustMs: number;
	ports: Record<string, PortTiming>;
}

export type SessionSummary = Record<MetricId, MetricSummary>;

export interface PublishInput {
	id: string;
	title: string;
	platform: 'linux' | 'macos';
	session: BenchmarkSession;
	summary: SessionSummary;
	ports: readonly Port[];
	verdicts: readonly Verdict[];
	/** Defective code in this session. See SessionInfo. */
	benched?: readonly BenchedCode[];
}

type NumberToken = { [NUMBER_TOKEN_KEY]: string };
type JsonReviver = (
	this: unknown,
	key: string,
	value: unknown,
	context?: { source?: string },
) => unknown;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNumberToken(value: unknown): value is NumberToken {
	return (
		isRecord(value) &&
		typeof value[NUMBER_TOKEN_KEY] === 'string' &&
		Object.keys(value).length === 1
	);
}

function parseJson(text: string): unknown {
	// JSON number tokens keep their source text. Sink values must never pass through Number.
	const parseWithSource = JSON.parse as (source: string, reviver?: JsonReviver) => unknown;
	return parseWithSource(text, (_key, value, context) => {
		if (typeof value === 'number' && typeof context?.source === 'string') {
			return { [NUMBER_TOKEN_KEY]: context.source };
		}
		return value;
	});
}

function numericValue(value: unknown): number {
	if (isNumberToken(value)) {
		return Number(value[NUMBER_TOKEN_KEY]);
	}
	if (typeof value === 'number') {
		return value;
	}
	if (typeof value === 'string') {
		return Number(value);
	}
	return Number.NaN;
}

function rawFileName(id: string): string {
	return id.endsWith('.json') ? id : `${id}.json`;
}

function parseError(id: string, rowIndex: number, message: string): Error {
	return new Error(`raw file ${rawFileName(id)}, row ${rowIndex}: ${message}`);
}

function canonicalU64(text: string, id: string, rowIndex: number): string {
	const trimmed = text.trim();
	if (!/^\d+$/.test(trimmed)) {
		throw parseError(id, rowIndex, `sink value ${text} is not an unsigned decimal integer`);
	}
	const canonical = trimmed.replace(/^0+(?=\d)/, '');
	if (BigInt(canonical) > U64_MAX) {
		throw parseError(id, rowIndex, `sink value ${text} does not fit in 64 bits`);
	}
	return canonical;
}

function sinkPartText(value: unknown, id: string, rowIndex: number): string {
	if (isNumberToken(value)) {
		return canonicalU64(value[NUMBER_TOKEN_KEY], id, rowIndex);
	}
	if (typeof value === 'string') {
		return canonicalU64(value, id, rowIndex);
	}
	throw parseError(id, rowIndex, 'sink value is not an exact decimal integer literal');
}

function parseSinkParts(value: unknown, id: string, rowIndex: number): string[] {
	if (typeof value === 'string') {
		return value.split(':').map((part) => canonicalU64(part, id, rowIndex));
	}
	if (Array.isArray(value)) {
		return value.map((part) => sinkPartText(part, id, rowIndex));
	}
	throw parseError(id, rowIndex, 'sink value is neither a colon-separated string nor an array');
}

function readMetrics(source: Record<string, unknown>): Partial<Record<TimingMetricId, number>> {
	const metrics: Partial<Record<TimingMetricId, number>> = {};
	for (const metric of TIMING_METRICS) {
		if (metric in source) {
			metrics[metric] = numericValue(source[metric]);
		}
	}
	return metrics;
}

function readSinks(
	source: Record<string, unknown>,
	id: string,
	rowIndex: number,
): Partial<Record<SinkId, string[]>> {
	const sinks: Partial<Record<SinkId, string[]>> = {};
	for (const sink of SINKS) {
		if (sink in source) {
			sinks[sink] = parseSinkParts(source[sink], id, rowIndex);
		}
	}
	return sinks;
}

function readRow(id: string, rowIndex: number, value: unknown, legacy: boolean): BenchmarkRun {
	if (!isRecord(value)) {
		throw parseError(id, rowIndex, 'run row is not an object');
	}
	const round = numericValue(value.round);
	if (!Number.isInteger(round) || round < 0) {
		throw parseError(id, rowIndex, 'round is not a non-negative integer');
	}
	if (typeof value.lang !== 'string' || value.lang.length === 0) {
		throw parseError(id, rowIndex, 'lang is missing or empty');
	}
	const metricSource = legacy ? value : value.metrics_ns;
	const sinkSource = legacy ? value : value.sinks;
	if (!isRecord(metricSource)) {
		throw parseError(id, rowIndex, 'metrics_ns is missing or is not an object');
	}
	if (!isRecord(sinkSource)) {
		throw parseError(id, rowIndex, 'sinks is missing or is not an object');
	}
	const load1 = value.load1 === undefined ? null : numericValue(value.load1);
	return {
		round,
		port: value.lang,
		load1,
		metricsNs: readMetrics(metricSource),
		sinks: readSinks(sinkSource, id, rowIndex),
	};
}

/** The program files that the harness ran for one port, from the recorded commands. */
function ranFiles(commands: unknown, port: string): string {
	const own = isRecord(commands) ? commands[port] : undefined;
	const files = Array.isArray(own) ? own.map((command) => (Array.isArray(command) ? command[0] : undefined)) : [];
	return files.map(String).sort().join(', ');
}

function readPrograms(
	id: string,
	value: unknown,
	commands: unknown,
): Record<string, Record<string, string>> | undefined {
	if (value === undefined) return undefined;
	const valid =
		isRecord(value) &&
		Object.values(value).every(
			(files) =>
				isRecord(files) &&
				Object.keys(files).length > 0 &&
				Object.values(files).every((hash) => typeof hash === 'string' && /^[0-9a-f]{64}$/.test(hash)),
		);
	if (!valid) throw new Error(`raw file ${rawFileName(id)}: config.programs does not hold SHA-256 values`);
	const programs = value as Record<string, Record<string, string>>;
	for (const [port, files] of Object.entries(programs)) {
		const hashed = Object.keys(files).sort().join(', ');
		const ran = ranFiles(commands, port);
		if (hashed !== ran) {
			throw new Error(`raw file ${rawFileName(id)}: port ${port} ran ${ran}, but has hashes for ${hashed}`);
		}
	}
	return programs;
}

/** Parse one raw session file in either the legacy row-array format or schema version 1. */
export function parseSession(id: string, text: string): BenchmarkSession {
	let data: unknown;
	try {
		data = parseJson(text);
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error);
		throw new Error(`raw file ${rawFileName(id)}: invalid JSON: ${detail}`);
	}
	if (Array.isArray(data)) {
		return {
			id,
			legacy: true,
			rows: data.map((row, index) => readRow(id, index, row, true)),
		};
	}
	if (isRecord(data) && numericValue(data.schema_version) === 1 && Array.isArray(data.rows)) {
		const config = isRecord(data.config) ? data.config : {};
		const languages = Array.isArray(config.languages) ? config.languages.map(String) : [];
		return {
			id,
			legacy: false,
			rows: data.rows.map((row, index) => readRow(id, index, row, false)),
			config: {
				rounds: numericValue(config.rounds),
				ports: languages.filter((language) => language !== 'Rust'),
				programs: readPrograms(id, config.programs, config.commands),
			},
		};
	}
	throw new Error(`raw file ${rawFileName(id)}: unrecognised session format`);
}

function verdictFor(
	ports: readonly Port[],
	verdicts: readonly Verdict[],
	portId: string,
	workload: WorkloadId,
): Verdict | undefined {
	const port = ports.find((candidate) => candidate.id === portId);
	if (!port) {
		return undefined;
	}
	return verdicts.find((verdict) => verdict.language === port.language && verdict.workload === workload);
}

/** A cell is benched today, or it was benched when the session ran. */
function isBenched(verdict: Verdict, inSession: readonly BenchedCode[] = []): boolean {
	return (
		verdict.verdict === 'benched' ||
		inSession.some((item) => item.language === verdict.language && item.workload === verdict.workload)
	);
}

function outputError(
	session: BenchmarkSession,
	round: number,
	port: string,
	output: string,
	found: string,
	rustValue: string,
): Error {
	return new Error(
		`raw file ${rawFileName(session.id)}, round ${round}, port ${port}, output ${output}: ` +
			`found ${found}, Rust value ${rustValue}. ` +
			'Fix the raw file, or change the verdict to benched.',
	);
}

function formatSink(parts: string[] | undefined): string {
	return parts === undefined ? 'missing' : parts.join(':');
}

function sinksMatch(sink: SinkId, rustParts: string[], parts: string[]): boolean {
	if (sink === 'ac_hits' && rustParts.length === 1 && parts.length === 2) {
		return parts[0] === rustParts[0] && parts[1] === rustParts[0];
	}
	return parts.length === rustParts.length && parts.every((part, index) => part === rustParts[index]);
}

/**
 * Check that the session holds every expected round and port, that every Rust run
 * gives the recorded reference outputs, and that every port agrees with Rust.
 * A mismatch is allowed only for a benched workload.
 */
export function checkOutputs(
	session: BenchmarkSession,
	ports: readonly Port[],
	verdicts: readonly Verdict[],
	expected: SessionInfo,
): void {
	if (session.rows.length === 0) {
		throw new Error(`raw file ${rawFileName(session.id)}: the session has no runs`);
	}
	const portIds = new Set(ports.map((port) => port.id));
	const rowsByRound = new Map<number, BenchmarkRun[]>();
	const seen = new Set<string>();

	for (const row of session.rows) {
		if (row.port !== 'Rust' && !portIds.has(row.port)) {
			throw new Error(
				`raw file ${rawFileName(session.id)}, round ${row.round}, port ${row.port}: ` +
					'the port is not in the port list',
			);
		}
		if (row.port !== 'Rust' && !expected.ports.includes(row.port)) {
			throw new Error(
				`raw file ${rawFileName(session.id)}, round ${row.round}, port ${row.port}: ` +
					'the port is not expected in this session. Add it in src/data/sessions.ts.',
			);
		}
		const duplicateKey = `${row.round}\0${row.port}`;
		if (seen.has(duplicateKey)) {
			throw new Error(
				`raw file ${rawFileName(session.id)}, round ${row.round}, port ${row.port}: ` +
					'the same port appears twice in one round',
			);
		}
		seen.add(duplicateKey);
		if (row.port !== 'Rust') {
			for (const workload of Object.values(SINK_WORKLOADS)) {
				if (!verdictFor(ports, verdicts, row.port, workload)) {
					throw new Error(
						`raw file ${rawFileName(session.id)}, round ${row.round}, port ${row.port}: ` +
							`no verdict covers workload ${workload}`,
					);
				}
			}
		}
		for (const metric of METRICS) {
			if (!(metric.id in row.metricsNs)) {
				throw new Error(
					`raw file ${rawFileName(session.id)}, round ${row.round}, port ${row.port}: ` +
						`missing metric ${metric.id}`,
				);
			}
		}
		for (const [metric, time] of Object.entries(row.metricsNs)) {
			if (time === undefined || !Number.isInteger(time) || time <= 0) {
				throw new Error(
					`raw file ${rawFileName(session.id)}, round ${row.round}, port ${row.port}: ` +
						`metric ${metric} has a non-integer or non-positive time ${time}`,
				);
			}
		}
		const rows = rowsByRound.get(row.round) ?? [];
		rows.push(row);
		rowsByRound.set(row.round, rows);
	}

	if (session.config) {
		const declared = `${session.config.rounds} rounds of ${[...session.config.ports].sort().join(', ')}`;
		const wanted = `${expected.rounds} rounds of ${[...expected.ports].sort().join(', ')}`;
		if (declared !== wanted) {
			throw new Error(
				`raw file ${rawFileName(session.id)}: the file declares ${declared}, but src/data/sessions.ts expects ${wanted}`,
			);
		}
	}

	for (let round = 0; round < expected.rounds; round += 1) {
		if (!rowsByRound.has(round)) {
			throw new Error(`raw file ${rawFileName(session.id)}, round ${round}: the round has no runs`);
		}
	}
	if (rowsByRound.size !== expected.rounds) {
		throw new Error(
			`raw file ${rawFileName(session.id)}: found ${rowsByRound.size} rounds, expected ${expected.rounds}`,
		);
	}

	for (const [round, rows] of rowsByRound) {
		const rust = rows.find((row) => row.port === 'Rust');
		if (!rust) {
			throw new Error(`raw file ${rawFileName(session.id)}, round ${round}: the round has no Rust run`);
		}
		const present = new Set(rows.filter((row) => row.port !== 'Rust').map((row) => row.port));
		for (const sink of SINKS) {
			const found = formatSink(rust.sinks[sink]);
			if (found !== expected.reference[sink]) {
				throw new Error(
					`raw file ${rawFileName(session.id)}, round ${round}, port Rust, output ${sink}: ` +
						`found ${found}, reference value ${expected.reference[sink]}. Fix the raw file.`,
				);
			}
		}
		for (const port of expected.ports) {
			if (!present.has(port)) {
				throw new Error(
					`raw file ${rawFileName(session.id)}, round ${round}, port ${port}: ` +
						'the port is missing from this round',
				);
			}
		}
		for (const row of rows) {
			for (const sink of SINKS) {
				const rustParts = rust.sinks[sink];
				const parts = row.sinks[sink];
				if (!rustParts) {
					throw outputError(session, round, 'Rust', sink, 'missing', 'missing');
				}
				if (!parts) {
					throw outputError(session, round, row.port, sink, 'missing', formatSink(rustParts));
				}
				if (row.port === 'Rust' || sinksMatch(sink, rustParts, parts)) {
					continue;
				}
				const verdict = verdictFor(ports, verdicts, row.port, SINK_WORKLOADS[sink]);
				if (!verdict || !isBenched(verdict, expected.benched)) {
					throw outputError(session, round, row.port, sink, formatSink(parts), formatSink(rustParts));
				}
			}
		}
	}
}

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	if (sorted.length % 2 === 1) {
		return sorted[middle];
	}
	return (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Return unrounded median milliseconds and ratios for every port present, including benched ports. */
export function summarise(session: BenchmarkSession): SessionSummary {
	const portIds = [...new Set(session.rows.filter((row) => row.port !== 'Rust').map((row) => row.port))];
	const result = {} as SessionSummary;
	for (const metric of METRICS) {
		const rustValues = session.rows
			.filter((row) => row.port === 'Rust')
			.map((row) => row.metricsNs[metric.id])
			.filter((value): value is number => value !== undefined);
		if (rustValues.length === 0) {
			throw new Error(`raw file ${rawFileName(session.id)}: no Rust timing for ${metric.id}`);
		}
		const rustMedianNs = median(rustValues);
		const metricSummary: MetricSummary = {
			rustMs: rustMedianNs / 1e6,
			ports: {},
		};
		for (const port of portIds) {
			const values = session.rows
				.filter((row) => row.port === port)
				.map((row) => row.metricsNs[metric.id])
				.filter((value): value is number => value !== undefined);
			if (values.length === 0) {
				throw new Error(`raw file ${rawFileName(session.id)}: no timing for ${port} in ${metric.id}`);
			}
			const medianNs = median(values);
			metricSummary.ports[port] = {
				ms: medianNs / 1e6,
				ratio: medianNs / rustMedianNs,
			};
		}
		result[metric.id] = metricSummary;
	}
	return result;
}

/** Publish one session in the table shape used by pages. Benched cells carry no timing keys. */
export function publish(input: PublishInput): SessionTable {
	const presentIds = [...new Set(input.session.rows.filter((row) => row.port !== 'Rust').map((row) => row.port))];
	const tablePorts = presentIds
		.map((id) => {
			const port = input.ports.find((candidate) => candidate.id === id);
			if (!port) {
				throw new Error(`raw file ${rawFileName(input.id)}: port ${id} is not in the port list`);
			}
			return port;
		})
		.sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));

	const rows = METRICS.map((metric) => {
		const summary = input.summary[metric.id];
		return {
			metric: metric.id,
			rustMs: summary.rustMs,
			cells: tablePorts.map((port) => {
				const verdict = input.verdicts.find(
					(candidate) => candidate.language === port.language && candidate.workload === metric.workload,
				);
				if (!verdict) {
					throw new Error(
						`raw file ${rawFileName(input.id)}: no verdict covers ${port.language} ${metric.workload}`,
					);
				}
				if (isBenched(verdict, input.benched)) {
					return { port: port.id, benched: true as const };
				}
				const timing = summary.ports[port.id];
				if (!timing) {
					throw new Error(`raw file ${rawFileName(input.id)}: no summary timing for ${port.id} ${metric.id}`);
				}
				return {
					port: port.id,
					benched: false as const,
					ms: timing.ms,
					ratio: timing.ratio,
				};
			}),
		};
	});

	const loads = input.session.rows
		.map((row) => row.load1)
		.filter((value): value is number => value !== null && Number.isFinite(value));
	if (loads.length === 0) {
		throw new Error(`raw file ${rawFileName(input.id)}: no load1 values`);
	}
	return {
		id: input.id,
		title: input.title,
		platform: input.platform,
		rounds: new Set(input.session.rows.map((row) => row.round)).size,
		load1: { min: Math.min(...loads), max: Math.max(...loads) },
		ports: tablePorts,
		rows,
	};
}

/** Validate verdict coverage and the existence of every extra-seed raw file. */
/**
 * An extra seed file must be a session whose expected output is not the output of
 * the default seeds. The build compares every run of that session with it.
 */
export function checkVerdicts(
	verdicts: readonly Verdict[],
	ports: readonly Port[],
	existingFileNames: readonly string[],
	sessions: Readonly<Record<string, SessionInfo>>,
): void {
	const languages = new Set(ports.map((port) => port.language));
	const files = new Set(existingFileNames);
	const covered = new Set<string>();
	for (const verdict of verdicts) {
		const key = `${verdict.language}\0${verdict.workload}`;
		if (covered.has(key)) {
			throw new Error(`two verdicts cover ${verdict.language} ${verdict.workload}`);
		}
		covered.add(key);
		if (!languages.has(verdict.language)) {
			throw new Error(`verdict names unknown language ${verdict.language}`);
		}
		if (verdict.verdict === 'cleared' && verdict.extraSeedFiles.length === 0) {
			throw new Error(`cleared verdict for ${verdict.language} ${verdict.workload} has no extraSeedFiles`);
		}
		const extraSeedPorts = new Set<string>();
		for (const file of verdict.extraSeedFiles) {
			if (!files.has(file)) {
				throw new Error(`verdict for ${verdict.language} ${verdict.workload} lists missing raw file ${file}`);
			}
			const session = sessions[file.replace(/\.json$/, '')];
			if (!session) {
				throw new Error(`verdict for ${verdict.language} ${verdict.workload} lists ${file}, which is not in the session list`);
			}
			const sink = SINKS.find((item) => SINK_WORKLOADS[item] === verdict.workload)!;
			if (session.reference[sink] === DEFAULT_SEED_OUTPUTS[sink]) {
				throw new Error(`verdict for ${verdict.language} ${verdict.workload} lists ${file}, which records the default seeds`);
			}
			for (const port of session.ports) extraSeedPorts.add(port);
		}
		if (verdict.verdict === 'cleared') {
			for (const port of ports) {
				if (port.language === verdict.language && !extraSeedPorts.has(port.id)) {
					throw new Error(`cleared verdict for ${verdict.language} ${verdict.workload} has no extra seed run of port ${port.id}`);
				}
			}
		}
	}
}

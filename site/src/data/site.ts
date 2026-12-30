import rawSiteData from '../generated/substrate.json';
import type { MetricId, Port, SessionTable, SiteData, Verdict, WorkloadId } from './types';
import { METRICS, WORKLOAD_LABELS } from './types';

export const siteData = rawSiteData as unknown as SiteData;

export function sessionById(id: string): SessionTable {
	const session = siteData.sessions.find((item) => item.id === id);
	if (!session) throw new Error(`Unknown session: ${id}`);
	return session;
}

export function sessionsByPlatform(platform: SessionTable['platform']): SessionTable[] {
	return siteData.sessions.filter((session) => session.platform === platform);
}

export function verdictsForLanguage(language: string): Verdict[] {
	return siteData.verdicts.filter((verdict) => verdict.language === language);
}

export function sessionsForLanguage(language: string): SessionTable[] {
	return siteData.sessions.filter((session) =>
		session.ports.some((port) => port.language === language),
	);
}

export function filterSessionForLanguage(session: SessionTable, language: string): SessionTable {
	const ports = session.ports.filter((port) => port.language === language);
	const portIds = new Set(ports.map((port) => port.id));
	return {
		...session,
		ports,
		rows: session.rows.map((row) => ({
			...row,
			cells: row.cells.filter((cell) => portIds.has(cell.port)),
		})),
	};
}

export function metricLabel(metric: MetricId): string {
	return METRICS.find((item) => item.id === metric)?.label ?? metric;
}

export function workloadLabel(workload: WorkloadId): string {
	return WORKLOAD_LABELS[workload];
}

export function portVariantsForLanguage(language: string): Port[] {
	const seen = new Map<string, Port>();
	for (const session of siteData.sessions) {
		for (const port of session.ports) {
			if (port.language === language && !seen.has(port.id)) seen.set(port.id, port);
		}
	}
	return [...seen.values()];
}

/** True when a session has benched cells of a port that is no longer benched today. */
export function repairedSince(id: string): boolean {
	const session = sessionById(id);
	return session.rows.some((row) =>
		row.cells.some((cell, index) => {
			if (!cell.benched) return false;
			const workload = METRICS.find((metric) => metric.id === row.metric)?.workload;
			return siteData.verdicts.some(
				(verdict) =>
					verdict.language === session.ports[index]?.language &&
					verdict.workload === workload &&
					verdict.verdict !== 'benched',
			);
		}),
	);
}

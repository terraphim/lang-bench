import type { SessionInfo } from './sessions';
import type { BenchmarkSession } from './summarise';
import type { Port, Verdict } from './types';

/**
 * After a repair, the default seeds cannot show which code a session timed: the old code can give
 * the same output. So a session may show a repaired workload only when it ran the same program
 * files as the session with other seeds that clears the verdict.
 */
export function checkRepairedPrograms(
	parsed: readonly BenchmarkSession[],
	ports: readonly Port[],
	verdicts: readonly Verdict[],
	sessions: Readonly<Record<string, SessionInfo>>,
): void {
	const files = (id: string, port: string): string => {
		const programs = parsed.find((session) => session.id === id)?.config?.programs;
		const own = programs?.[port];
		if (!own) throw new Error(`raw file ${id}.json: no program hashes for the repaired port ${port}`);
		return JSON.stringify(Object.entries(own).sort());
	};
	for (const verdict of verdicts) {
		const ranOldCode = (info: SessionInfo) =>
			(info.benched ?? []).some(
				(item) => item.language === verdict.language && item.workload === verdict.workload,
			);
		if (verdict.verdict === 'benched' || !Object.values(sessions).some(ranOldCode)) continue;
		const proofs = verdict.extraSeedFiles.map((file) => file.replace(/\.json$/, ''));
		for (const port of ports.filter((item) => item.language === verdict.language)) {
			const proof = proofs.find((id) => sessions[id]?.ports.includes(port.id));
			if (!proof) throw new Error(`the repaired port ${port.id} has no session with other seeds`);
			for (const [id, info] of Object.entries(sessions)) {
				if (ranOldCode(info) || !info.ports.includes(port.id)) continue;
				if (files(id, port.id) !== files(proof, port.id)) {
					throw new Error(`raw file ${id}.json: port ${port.id} ran other program files than in ${proof}.json`);
				}
			}
		}
	}
}

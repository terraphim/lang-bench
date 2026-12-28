/** Shared by the test files that run the real build and read the real output. */
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const SITE = resolve(import.meta.dir, '..');
export const REPO = resolve(SITE, '..');
export const BUILD_TIMEOUT = 120_000;

export async function run(cmd: string[], cwd: string) {
	const child = Bun.spawn(cmd, {
		cwd,
		stdout: 'pipe',
		stderr: 'pipe',
		env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', NO_COLOR: '1' },
	});
	const [out, err, code] = await Promise.all([
		new Response(child.stdout).text(),
		new Response(child.stderr).text(),
		child.exited,
	]);
	return { code, out, err, all: `${out}\n${err}` };
}

export const build = (site: string) => run([join(SITE, 'node_modules/.bin/astro'), 'build'], site);

export function htmlFiles(dir: string): string[] {
	return readdirSync(dir, { recursive: true, encoding: 'utf8' })
		.filter((name) => name.endsWith('.html'))
		.map((name) => join(dir, name));
}

import type { APIRoute } from 'astro';
import { siteData } from '../../data/site';

/** The data behind every table on the site. A benched cell has no timing. */
export const GET: APIRoute = () =>
	new Response(`${JSON.stringify(siteData, null, 2)}\n`, {
		headers: { 'Content-Type': 'application/json; charset=utf-8' },
	});

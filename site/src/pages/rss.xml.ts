import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { CORRECTIONS } from '../data/corrections';
import { POSTS, postById } from '../data/posts';
import { SITE_URL } from '../data/repo';

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

const items = [
	...POSTS.map((post) => ({
		title: post.title,
		link: `${SITE_URL}${post.url}`,
		pubDate: utc(post.date),
		description: `${post.summary} ${post.finding}`,
	})),
	...CORRECTIONS.map((item) => ({
		title: `Correction: ${postById(item.post).title}`,
		link: `${SITE_URL}/corrections/#${item.id}`,
		pubDate: utc(item.date),
		description: item.actual.replaceAll('`', ''),
	})),
].sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf());

export const GET: APIRoute = () =>
	rss({
		title: 'lang-bench: posts and corrections',
		description: 'Posts of the series Compilers at Dawn, and corrections to what we published.',
		site: SITE_URL,
		items,
		// Without this, the package adds a slash after the anchor of a correction.
		trailingSlash: false,
		customData: '<language>en-GB</language>',
	});

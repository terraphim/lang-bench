import { defineRouteMiddleware } from '@astrojs/starlight/route-data';

const PARENTS = ['/languages/', '/posts/'];

/** Language pages and posts are not in the sidebar, so their parent entry shows the place. */
export const onRequest = defineRouteMiddleware((context) => {
	const { pathname } = context.url;
	const parent = PARENTS.find((path) => pathname.startsWith(path) && pathname !== path);
	if (!parent) return;
	const route = context.locals.starlightRoute;
	// Starlight shares the entries between pages, so this makes a copy.
	route.sidebar = route.sidebar.map((entry) =>
		entry.type === 'link' && entry.href === parent
			? { ...entry, attrs: { ...entry.attrs, 'aria-current': 'true' } }
			: entry,
	);
});

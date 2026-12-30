// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import diagrams from './src/integrations/diagrams';
import markdownPages from './src/integrations/markdown-pages';
import markdownTables from './src/integrations/scroll-tables';
import substrateData from './src/integrations/substrate-data';
import textColumns from './src/integrations/text-columns';
import { sidebar } from './src/data/pages';
import { BANNER_ALT, REPO_URL, SITE_URL } from './src/data/repo';

const previewImage = `${SITE_URL}/img/bench-press-social.jpg`;

// https://astro.build/config
export default defineConfig({
	site: SITE_URL,
	// The Astro 7 default drops the space before a link that starts a source line.
	compressHTML: true,
	integrations: [
		substrateData(),
		markdownTables(),
		diagrams(),
		starlight({
			title: 'lang-bench',
			description:
				'Bit-exact language benchmarks against a Rust reference, with verdicts before timings.',
			locales: {
				root: {
					label: 'English',
					lang: 'en-GB',
				},
			},
			components: {
				Footer: './src/components/Footer.astro',
				PageTitle: './src/components/PageTitle.astro',
				SiteTitle: './src/components/SiteTitle.astro',
			},
			customCss: [
				'@fontsource-variable/inter',
				'@fontsource-variable/geist-mono',
				'./src/styles/theme.css',
			],
			expressiveCode: {
				themes: ['github-dark-high-contrast', 'github-light-high-contrast'],
				styleOverrides: {
					borderWidth: '0',
					borderRadius: '0.625rem',
					codeBackground: 'var(--lb-card)',
					codeFontSize: '0.8125rem',
					codeLineHeight: '1.4375rem',
					codePaddingBlock: '0.875rem',
					codePaddingInline: '1rem',
					frames: { frameBoxShadowCssValue: 'none' },
				},
			},
			social: [{ icon: 'github', label: 'GitHub', href: REPO_URL }],
			head: [
				{
					tag: 'link',
					attrs: {
						rel: 'alternate',
						type: 'application/rss+xml',
						title: 'lang-bench: posts and corrections',
						href: '/rss.xml',
					},
				},
				...Object.entries({
					'og:image': previewImage,
					'og:image:type': 'image/jpeg',
					'og:image:width': '1200',
					'og:image:height': '630',
					'og:image:alt': BANNER_ALT,
				}).map(([property, content]) => ({
					tag: /** @type {const} */ ('meta'),
					attrs: { property, content },
				})),
				...Object.entries({
					'twitter:card': 'summary_large_image',
					'twitter:image': previewImage,
					'twitter:image:alt': BANNER_ALT,
				}).map(([name, content]) => ({
					tag: /** @type {const} */ ('meta'),
					attrs: { name, content },
				})),
			],
			pagination: false,
			routeMiddleware: './src/route-data.ts',
			disable404Route: true,
			sidebar: sidebar(),
		}),
		markdownPages(),
		textColumns(),
	],
});

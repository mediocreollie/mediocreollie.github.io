// @ts-check

import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig, fontProviders } from 'astro/config';
import googleAnalytics from './src/integrations/googleAnalytics.mjs';

// https://astro.build/config
export default defineConfig({
	site: 'https://olliewritesthings.com',
	integrations: [mdx(), sitemap({
		// Static HTML tools in public/ aren't part of Astro's route list.
		customPages: ['drop-item', 'beths-hangman', 'fit'].map(
			slug => `https://olliewritesthings.com/${slug}/`
		),
		filter: page => !/^\/(admin|template|home-time|cocobella)(\/|$)/.test(new URL(page).pathname),
	}), googleAnalytics({ measurementId: 'G-0FSE8E22XL' })],
	fonts: [
		{
			provider: fontProviders.local(),
			name: 'Atkinson',
			cssVariable: '--font-atkinson',
			fallbacks: ['sans-serif'],
			options: {
				variants: [
					{
						src: ['./src/assets/fonts/atkinson-regular.woff'],
						weight: 400,
						style: 'normal',
						display: 'swap',
					},
					{
						src: ['./src/assets/fonts/atkinson-bold.woff'],
						weight: 700,
						style: 'normal',
						display: 'swap',
					},
				],
			},
		},
	],
});

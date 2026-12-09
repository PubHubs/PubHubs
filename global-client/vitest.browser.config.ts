// Runs the tests in test/browser in a real browser engine instead of jsdom, for what only a layout
// engine can answer - whether something is actually visible on screen. WebKit, because that is what
// Safari on iOS (and every other browser on iOS) renders with.
import viteConfig from './vite.config.ts';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig, mergeConfig } from 'vitest/config';

// The jsdom setup (environment, setup files) does not apply here, and mergeConfig would concatenate
// its setup files with ours rather than replace them.
const { test: _jsdomTestConfig, ...appConfig } = viteConfig;

export default mergeConfig(
	appConfig,
	defineConfig({
		// The app is served under /client/ in production; the test server serves from the root.
		base: '/',
		// Bundled up front: optimised on first use, they would make Vite reload the page halfway a test.
		optimizeDeps: {
			include: ['@privacybydesign/yivi-core', '@privacybydesign/yivi-web', 'qrcode', 'deepmerge', '@vue/test-utils'],
		},
		test: {
			root: './',
			include: ['test/browser/**/*.browser.test.ts'],
			setupFiles: ['./test/browser/setup.ts'],
			browser: {
				enabled: true,
				headless: true,
				provider: playwright(),
				instances: [{ browser: 'webkit' }],
				screenshotFailures: false,
			},
		},
	}),
);

// Packages
import { App, type URLOpenListenerEvent } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import type { Router } from 'vue-router';

/** The path of the page a link names (in its fragment), if any. */
const linkedPath = (url: string): string | undefined => {
	const path = new URL(url).hash.slice(1);
	return path.startsWith('/') ? path : undefined;
};

/**
 * Puts the page of the link that started the native app in the address, like loading that link on the
 * web. Call before the router exists: a navigation afterwards can lose from the navigation guard's
 * redirect to the last visited hub. An address that already has a page (after a reload) is kept.
 */
const applyLaunchLink = async (): Promise<void> => {
	if (!Capacitor.isNativePlatform() || window.location.hash) return;

	const launch = await App.getLaunchUrl();
	const path = launch && linkedPath(launch.url);
	if (path) window.location.hash = path;
};

/**
 * Opens the page a link to the web app (https://app.pubhubs.net/#/hub/...) names, when the OS opens
 * that link in the native app instead of the browser. A link without a page only brings the app to
 * the front. Does nothing on the web.
 */
const initAppLinks = async (router: Router): Promise<void> => {
	if (!Capacitor.isNativePlatform()) return;

	await App.addListener('appUrlOpen', ({ url }: URLOpenListenerEvent) => {
		const path = linkedPath(url);
		if (!path) return;

		// Forced, because the router doesn't see the user move between rooms (stores/hubs.ts uses
		// history.replaceState), so it can think we're still in the room the link names.
		void router.push({ ...router.resolve(path), force: true });
	});
};

export { applyLaunchLink, initAppLinks };

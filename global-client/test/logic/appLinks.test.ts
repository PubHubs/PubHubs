// Packages
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

// Logic
import { applyLaunchLink, initAppLinks } from '@global-client/logic/appLinks';

vi.mock('@capacitor/app', () => ({ App: { addListener: vi.fn(), getLaunchUrl: vi.fn() } }));

const page = { template: '<div />' };
const createTestRouter = () =>
	createRouter({
		history: createMemoryHistory(),
		routes: [
			{ path: '/', name: 'hubs-overview', component: page },
			{ path: '/hub/:name/:roomId?', name: 'hub', component: page },
		],
	});

const openLink = (url: string) => {
	const handler = vi.mocked(App.addListener).mock.calls[0][1] as unknown as (event: { url: string }) => void;
	handler({ url });
};

describe('app links', () => {
	afterEach(() => {
		window.location.hash = '';
		vi.mocked(App.getLaunchUrl).mockReset();
		vi.mocked(App.addListener).mockReset();
		vi.restoreAllMocks();
	});

	test('does nothing on the web', async () => {
		await applyLaunchLink();
		await initAppLinks(createTestRouter());
		expect(App.getLaunchUrl).not.toHaveBeenCalled();
		expect(App.addListener).not.toHaveBeenCalled();
	});

	test('opens the room a link names, also when the router thinks it is there already', async () => {
		vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
		const router = createTestRouter();
		const navigated = vi.fn();
		router.afterEach(navigated);
		await initAppLinks(router);

		const url = 'https://app.pubhubs.net/#/hub/Test%20hub/!room%3Ahub.example?EventId=abc';
		openLink(url);
		await vi.waitFor(() => expect(navigated).toHaveBeenCalledTimes(1));

		const { name, params, query } = router.currentRoute.value;
		expect({ name, params, query }).toEqual({ name: 'hub', params: { name: 'Test hub', roomId: '!room:hub.example' }, query: { EventId: 'abc' } });

		openLink(url);
		await vi.waitFor(() => expect(navigated).toHaveBeenCalledTimes(2));
		expect(navigated.mock.calls[1][2]).toBeUndefined();
	});

	test('starts on the page of the link that started the app, but keeps the page after a reload', async () => {
		vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
		vi.mocked(App.getLaunchUrl).mockResolvedValue({ url: 'https://app.pubhubs.net/#/hub/Test%20hub/!room%3Ahub.example' });
		await applyLaunchLink();
		expect(window.location.hash).toBe('#/hub/Test%20hub/!room%3Ahub.example');

		window.location.hash = '/register';
		await applyLaunchLink();
		expect(window.location.hash).toBe('#/register');
	});

	test('stays where it is for a link without a page', async () => {
		vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
		const router = createTestRouter();
		const push = vi.spyOn(router, 'push');
		await initAppLinks(router);

		openLink('https://app.pubhubs.net');
		openLink('https://app.pubhubs.net/client/#');
		expect(push).not.toHaveBeenCalled();
	});
});

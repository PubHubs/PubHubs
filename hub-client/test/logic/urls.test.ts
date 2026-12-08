// Packages
import { afterEach, describe, expect, test, vi } from 'vitest';

// Logic
import { getHubUrl, getRoomUrl } from '@hub-client/logic/core/urls';

const label = 'a'.repeat(52);

describe('shareable urls', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	test('point to the global client the hub is in', () => {
		expect(getHubUrl('Test hub', 'https://main.example')).toBe('https://main.example/#/hub/Test%20hub/');
		expect(getRoomUrl('!room:hub.example?token=x', 'Test hub', 'https://main.example')).toBe(
			'https://main.example/#/hub/Test%20hub/!room%3Ahub.example',
		);
	});

	test.each([
		['Android', `${label}.hubs.pubhubs-app.invalid`, 'https://pubhubs-app.invalid'],
		['iOS', `${label}.hubs.app-shell.pubhubs.net`, 'capacitor://app-shell.pubhubs.net'],
	])('point to the web app in the %s app', (_platform, hostname, parentUrl) => {
		vi.stubGlobal('location', { hostname });
		expect(getHubUrl('Test hub', parentUrl)).toBe('https://app.pubhubs.net/#/hub/Test%20hub/');
		expect(getRoomUrl('!room:hub.example', 'Test hub', parentUrl)).toBe('https://app.pubhubs.net/#/hub/Test%20hub/!room%3Ahub.example');
	});
});

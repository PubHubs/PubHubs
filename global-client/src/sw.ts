/// <reference lib="webworker" />

/**
 * Service worker of the web client. It exists only for notifications: Chrome on Android has no
 * Notification constructor, only ServiceWorkerRegistration.showNotification. It deliberately has no
 * fetch handler, so it never caches anything (an earlier precaching worker broke cache busting).
 */

// Types

type NotificationData = { hubName?: string; roomId?: string };

const sw = globalThis as unknown as ServiceWorkerGlobalScope;

// Lifecycle

sw.addEventListener('install', () => {
	sw.skipWaiting();
});

sw.addEventListener('activate', (event) => {
	// Clear what the old precaching worker may have left behind on this device.
	event.waitUntil(
		caches
			.keys()
			.then((names) => Promise.all(names.map((name) => caches.delete(name))))
			.then(() => sw.clients.claim()),
	);
});

// Notifications

sw.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const { hubName, roomId } = (event.notification.data ?? {}) as NotificationData;
	event.waitUntil(openHub(hubName, roomId));
});

/**
 * Bring the client to the front and show the hub, at the room if there is one. An open window is
 * told what to show rather than navigated, so it does not reload.
 */
const openHub = async (hubName?: string, roomId?: string) => {
	const windows = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
	const client = windows[0];
	if (client) {
		await client.focus();
		if (hubName) client.postMessage({ openHub: hubName, roomId });
		return;
	}
	const room = roomId ? `/${encodeURIComponent(roomId)}` : '';
	const hash = hubName ? `#/hub/${encodeURIComponent(hubName)}${room}` : '';
	await sw.clients.openWindow(sw.registration.scope + hash);
};

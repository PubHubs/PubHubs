/**
 * Utilities for constructing shareable URLs
 */
import { isNativeHubOrigin } from '@hub-client/logic/utils/nativeHubOrigin';

/** The web app, whose links the native app opens (AndroidManifest.xml, App.entitlements). */
const WEB_APP_URL = 'https://app.pubhubs.net';

/**
 * In the native app the parent is the app's own shell, which nothing outside the app can open.
 */
function shareableUrl(fragment: string, parentUrl: string): string {
	const baseUrl = isNativeHubOrigin(window.location.hostname) ? WEB_APP_URL : parentUrl;
	return new URL(fragment, baseUrl).href;
}

/**
 * Constructs the hub URL for sharing
 * @param hubName - The name of the hub
 * @param parentUrl - The parent application URL
 * @returns The full shareable hub URL
 */
export function getHubUrl(hubName: string, parentUrl: string): string {
	return shareableUrl(`#/hub/${encodeURIComponent(hubName)}/`, parentUrl);
}

/**
 * Constructs the room URL for sharing
 * @param roomId - The Matrix room ID
 * @param hubName - The name of the hub
 * @param parentUrl - The parent application URL
 * @returns The full shareable room URL (without access tokens)
 */
export function getRoomUrl(roomId: string, hubName: string, parentUrl: string): string {
	// Remove any access tokens or query parameters
	const cleanRoomId = roomId.split('?')[0];
	return shareableUrl(`#/hub/${encodeURIComponent(hubName)}/${encodeURIComponent(cleanRoomId)}`, parentUrl);
}

/**
 * Which hubs the native app can run its bundled hub-client against. On the web every hub serves its own
 * hub-client, so the client always matches the hub. The app bundles one hub-client for all hubs, so a hub
 * that is older than the app may lack what that client needs (see "Compatibility with the app" in
 * docs/hub-api.md).
 */

type Version = [major: number, minor: number, patch: number];

/**
 * The oldest hub release the app supports: the first with pubhubs_hub/modules/pubhubs/_native_app.py,
 * which lets the app's hub origins through CORS. Raise it when the app's hub-client no longer works with
 * an older hub release.
 */
const MIN_HUB_VERSION: Version = [3, 6, 0];

/**
 * Parses a hub's `hub_version` from `.ph/info`: a release tag (`v3.6.1`, `v3.6.1-rc1`) or, for a build
 * that is not a tag, `git describe` output (`v3.6.1-12-gabc1234`). Only major.minor.patch counts, so a
 * build after a release counts as that release. Anything else, like `n/a`, gives undefined.
 */
function parseHubVersion(version: string | undefined): Version | undefined {
	const match = version?.trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:-.*)?$/);
	return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : undefined;
}

/**
 * Whether the app's hub-client can run against a hub with this `hub_version`. A version we can't read is
 * let through: development hubs report `n/a`, and the hub-client is then loaded as it always was.
 */
function isHubVersionSupported(version: string | undefined): boolean {
	const parsed = parseHubVersion(version);
	if (!parsed) return true;
	for (let i = 0; i < parsed.length; i++) {
		if (parsed[i] !== MIN_HUB_VERSION[i]) return parsed[i] > MIN_HUB_VERSION[i];
	}
	return true;
}

export { isHubVersionSupported, parseHubVersion };

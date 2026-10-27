# iOS test plan for hub isolation

The checks from [Hub isolation](hub-isolation.md) that still have to be run on an iPhone. Android
passed them all. Fill in the results at the bottom when you run them.

## Setup

- Web Inspector on (iPhone: **Settings → Apps → Safari → Advanced**; Mac: **Safari → Settings → Advanced → Show features for web developers**).
- Two test hubs and PHC running, `npm run cap:run:ios`, log in, open both hubs once, leave hub 0 open.
- **Safari → Develop → [iPhone] → PubHubs**. Pick the context next to the console prompt and check it with `location.origin`:
    - shell: `capacitor://app-shell.pubhubs.net`
    - hub 0: `capacitor://<label>.hubs.app-shell.pubhubs.net`

## 1. IndexedDB persists on the hub origins

**Why:** the first run found no databases in the hub frames. Without IndexedDB the hub client silently runs from memory, and nothing survives a restart (Matrix store, offline data).

In **hub 0**:

```js
(async () => {
	const open = indexedDB.open('isolation-probe', 1);
	open.onupgradeneeded = () => open.result.createObjectStore('probe');
	const db = await new Promise((ok, fail) => ((open.onsuccess = () => ok(open.result)), (open.onerror = () => fail(open.error))));
	const tx = db.transaction('probe', 'readwrite');
	tx.objectStore('probe').put(new Date().toISOString(), 'marker');
	await new Promise((ok) => (tx.oncomplete = ok));
	db.close();
	console.log('written; databases:', (await indexedDB.databases()).map((d) => d.name));
})();
```

Force-quit the app, relaunch, open hub 0, and in **hub 0**:

```js
(async () => {
	const open = indexedDB.open('isolation-probe', 1);
	const db = await new Promise((ok, fail) => ((open.onsuccess = () => ok(open.result)), (open.onerror = () => fail(open.error))));
	let marker = '(none)';
	if (db.objectStoreNames.contains('probe')) {
		const get = db.transaction('probe').objectStore('probe').get('marker');
		marker = await new Promise((ok) => (get.onsuccess = () => ok(get.result)));
	}
	db.close();
	console.log('marker:', marker, 'databases:', (await indexedDB.databases()).map((d) => d.name));
})();
```

**Pass:** both runs list `matrix-js-sdk:pubhubs-db-…`, the marker shows the time from before the restart, and `await document.hasStorageAccess()` is `true` in hub 0. Clean up with `indexedDB.deleteDatabase('isolation-probe')`.

## 2. The shell can't be navigated to a hub

**Why:** otherwise a hub page could replace the app. Android has its own block for this; on iOS we
rely on Capacitor's navigation policy (`WebViewDelegationHandler`), which cancels top-level
navigations away from the app's own URL, and that hasn't been checked on a device yet.

In the **shell**:

```js
const hubFrame = document.querySelector('iframe[src*=".hubs."]');
hubFrame ? (location.href = hubFrame.src) : 'no hub frame: wrong context';
```

**Pass:** the app stays on the shell. If the whole app turns into the hub client, iOS needs a native block.

## 3. A hub frame refuses a wrong server

**Why:** a hub frame gets its server address from its own URL, so it must refuse to log in anywhere but the server the app expects.

Switch to hub 1 and back first, so hub 0 is on its own origin. Then in **hub 0**:

```js
const q = new URLSearchParams(location.search);
q.set('HUB_URL', 'http://evil.example');
location.search = q.toString();
```

**Pass:** the console logs `Handshake refused: the parent expects a different hub server`, and the Network tab shows no request to `evil.example`. Switch hubs again to restore.

## Results

This run was on `pubhubs-app.invalid`, before iOS moved to `app-shell.pubhubs.net` because of test 1.

Date: 26 October 2026 Device / iOS: iPhone 8 / iOS 16.7.16, and iPhone 11 simulator / iOS 26.2 Commit: 80ac65995

Both gave the same results.

| Test | Result | Notes |
| --- | --- | --- |
| 1. IndexedDB persists | ❌ | Writing works, but `indexedDB.databases()` lists nothing in hub frames, not even the probe right after writing it, and the marker is gone after a restart. The shell lists `pubhubs-image-cache`. `document.hasStorageAccess()` is `false` in hub frames and `true` in the shell: WebKit treats the hub origins as third-party to the shell, so their storage is not persisted. |
| 2. Shell navigation refused | ✅ | The top frame stays `capacitor://pubhubs-app.invalid`. |
| 3. Wrong server refused | ✅ | Run as written, the reloaded frame gets no handshake reply at all, because the shell only answers a `Sync` while its own `startCommunication` is pending. So it stays blank without logging the refusal. After sending the shell's reply (`settings` with the real `hubServerUrl`) to it from the shell: `Handshake refused: the parent expects a different hub server`. No request to `evil.example`. |

The other checks from the [Android table](hub-isolation.md#checks-on-android), on the iPhone 8 only:

| Check | Result |
| --- | --- |
| A hub's origin matches the label derived from its `hubId` | ✅ |
| `parent.document`, `parent.localStorage`, `top.location.href` throw `SecurityError` in a hub | ✅ |
| No `PHauthToken` or `UserSecret` in a hub's `localStorage` | ✅ |
| `parent.frames`: the hub's own frames are readable, the other hub's frames blocked | ✅ |
| The shell can't read `contentWindow.document` of hub frames | ✅ |
| A hub frame loaded on another hub's origin, with its own `hubId`: "hub-client refuses to start" | ✅ |
| No native bridge in hub frames | ❌ `Capacitor.isNativePlatform()` is `true` and `webkit.messageHandlers.bridge` exists. A hub frame's `StatusBar.getInfo` and `Filesystem.readdir` calls ran natively; the replies went to the shell. |

**Why test 1 fails.** WebKit decides the site of a host with `RegistrableDomain`, which falls back to
the whole host when `topPrivatelyControlledDomain` finds no public suffix in it. On Apple platforms
only known TLDs count (`isPublicSuffixCF`), and `.invalid` isn't one, so every hub origin is a site of
its own. Chromium's suffix list treats an unknown TLD as a public suffix (the `*` rule), so on Android
the hubs are same-site with the shell, as intended.

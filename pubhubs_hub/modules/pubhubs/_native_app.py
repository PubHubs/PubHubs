"""The origins under which the PubHubs native app runs this hub's hub client.

The app bundles the hub client and serves it for every hub on an origin of its own,
<label>.hubs.<app host>, with the label derived from the hub id.  The same label is
computed by hub-client (src/logic/utils/nativeHubOrigin.ts); keep the two in sync (their tests
share test vectors).  The Android app (HubOriginWebViewClient.java) only checks a host's shape.

Core resolves the hub id from PHC and records it here, so that HubClientApi, a separate module,
can allow exactly this hub's own native origins in CORS."""

import base64

from ._base64url import b64url_decode

# The app serves its pages over 'https' on Android and 'capacitor' on iOS (capacitor.config.ts), and
# on a different host: WebKit gives frames under '.invalid' no persistent storage, so iOS uses a real
# domain (ios/App/App/PubHubsBridgeViewController.swift).
NATIVE_HUB_HOST_SUFFIXES = {
    "https": ".hubs.pubhubs-app.invalid",
    "capacitor": ".hubs.app-shell.pubhubs.net",
}

_own_hub_id = None


def set_own_hub_id(hub_id):
    """Record this hub's id (unpadded base64url), once Core has resolved it."""
    global _own_hub_id
    _own_hub_id = hub_id


def native_hub_label(hub_id):
    """Lowercase unpadded base32 of the 32-byte hub id: hostnames ignore case, base64url does not."""
    return base64.b32encode(b64url_decode(hub_id)).decode("ascii").rstrip("=").lower()


def native_hub_origins(hub_id):
    label = native_hub_label(hub_id)
    return [f"{scheme}://{label}{suffix}" for scheme, suffix in NATIVE_HUB_HOST_SUFFIXES.items()]


def own_native_hub_origins():
    """This hub's native origins, or none while its hub id is not known yet."""
    if _own_hub_id is None:
        return []
    return native_hub_origins(_own_hub_id)

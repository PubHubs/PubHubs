import Capacitor

/// The app's root view controller (Main.storyboard).
///
/// On iOS the app runs on `capacitor://app-shell.pubhubs.net` instead of the `server.hostname` in
/// capacitor.config.ts (`pubhubs-app.invalid`, which Android keeps). WebKit only counts known TLDs
/// as public suffixes, so under `.invalid` every hub origin (`<label>.hubs.<shell host>`) would be a
/// site of its own, third-party to the shell, and get no persistent storage. Under `pubhubs.net` the
/// shell and the hubs are same-site again. No web page can have a `capacitor://` origin, so the
/// hostname doesn't need to be unresolvable here.
///
/// If you change this value, also update NATIVE_SHELL_ORIGINS and the hub host suffixes in hub-client
/// (src/stores/messagebox.ts, src/logic/utils/nativeHubOrigin.ts) and pubhubs_hub's _native_app.py.
class PubHubsBridgeViewController: CAPBridgeViewController {
    override func instanceDescriptor() -> InstanceDescriptor {
        let descriptor = super.instanceDescriptor()
        descriptor.urlHostname = "app-shell.pubhubs.net"
        return descriptor
    }
}

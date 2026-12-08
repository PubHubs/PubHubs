import Capacitor
import WebKit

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
///
/// It also keeps hub frames away from the native bridge, see `ShellOnlyMessageHandler`.
class PubHubsBridgeViewController: CAPBridgeViewController {
    private static let shellScheme = "capacitor"
    private static let shellHost = "app-shell.pubhubs.net"

    override func instanceDescriptor() -> InstanceDescriptor {
        let descriptor = super.instanceDescriptor()
        descriptor.urlHostname = Self.shellHost
        return descriptor
    }

    /// Keeps the secure text field whose canvas holds the web view alive, see `hideFromScreenCaptures`.
    private var secureField: UITextField?

    override func viewDidLoad() {
        super.viewDidLoad()
        #if !DEBUG
        hideFromScreenCaptures()
        #endif
    }

    /// Release builds keep the app out of screenshots, screen recordings and screen mirroring, so
    /// nothing that works from a capture sees a chat. Debug builds allow them for development (the
    /// smoke test checks a Simulator screenshot).
    ///
    /// iOS has no API for this. A secure text field's text is left out of every capture, though,
    /// and the field draws it in a canvas subview that keeps this for anything put inside it. So the
    /// web view moves into that canvas. This relies on UIKit internals: if an iOS release changes the
    /// field, the web view stays where it is and can be captured again.
    private func hideFromScreenCaptures() {
        guard let webView else { return }
        let field = UITextField()
        field.isSecureTextEntry = true
        guard let canvas = field.subviews.first else {
            NSLog("PubHubs: could not find the secure text field's canvas, screenshots stay allowed")
            return
        }
        secureField = field
        canvas.subviews.forEach { $0.removeFromSuperview() }
        // Out of the field, so it never takes taps and opens the keyboard.
        canvas.removeFromSuperview()
        canvas.isUserInteractionEnabled = true

        let container = UIView(frame: webView.frame)
        container.backgroundColor = webView.backgroundColor
        canvas.frame = container.bounds
        canvas.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        container.addSubview(canvas)
        webView.frame = canvas.bounds
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        canvas.addSubview(webView)
        view = container
    }

    /// Called once the web view and the bridge exist, before anything is loaded: put the filter in
    /// front of Capacitor's `bridge` message handler.
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        guard let capacitorHandler = (bridge as? CapacitorBridge)?.webViewDelegationHandler,
              let controller = webView?.configuration.userContentController else {
            // Without the filter every frame could call native plugins, so don't carry on quietly.
            fatalError("PubHubs: could not put the bridge filter in front of Capacitor's message handler")
        }
        controller.removeScriptMessageHandler(forName: "bridge")
        controller.add(
            ShellOnlyMessageHandler(forwardingTo: capacitorHandler, scheme: Self.shellScheme, host: Self.shellHost),
            name: "bridge"
        )
        bridge?.registerPluginInstance(AppLinksPlugin())
    }
}

/// Keeps links to the web app that are tapped inside the app in the app. Capacitor would hand them to
/// the system, and iOS opens an app's own universal links in Safari when the app itself asks for it.
/// Delivers them to JS the way a link from another app arrives (global-client/src/logic/appLinks.ts).
@objc(AppLinksPlugin)
private final class AppLinksPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "AppLinksPlugin"
    let jsName = "AppLinks"
    let pluginMethods: [CAPPluginMethod] = []

    override func shouldOverrideLoad(_ navigationAction: WKNavigationAction) -> NSNumber? {
        // A page that a hub loads into a frame of its own isn't a link the user follows.
        if let frame = navigationAction.targetFrame, !frame.isMainFrame { return nil }
        guard let url = navigationAction.request.url,
              url.scheme == "https", url.host == "app.pubhubs.net" else { return nil }
        _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: url)
        return true
    }
}

/// Capacitor registers its `bridge` message handler with `WKUserContentController.add(_:name:)`, which
/// exposes `window.webkit.messageHandlers.bridge` to every frame, and its
/// `userContentController(_:didReceive:)` never looks at `message.frameInfo`. A hub frame could
/// therefore call native plugins (Filesystem, Share, ...).
///
/// This handler takes Capacitor's place under the same name and only passes on a message that comes
/// from the main frame, on the app's own origin. Anything else is dropped without a reply, so a hub
/// frame never gets a result or an error from the bridge.
private final class ShellOnlyMessageHandler: NSObject, WKScriptMessageHandler {
    private let capacitorHandler: WKScriptMessageHandler
    private let scheme: String
    private let host: String

    init(forwardingTo capacitorHandler: WKScriptMessageHandler, scheme: String, host: String) {
        self.capacitorHandler = capacitorHandler
        self.scheme = scheme
        self.host = host
        super.init()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        let origin = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, origin.`protocol` == scheme, origin.host == host else {
            return
        }
        capacitorHandler.userContentController(userContentController, didReceive: message)
    }
}

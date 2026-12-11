// Packages
import { defineStore } from 'pinia';

// Logic
import filters from '@hub-client/logic/core/filters';
import { hubStorage } from '@hub-client/logic/core/hubStorage';
import { createLogger } from '@hub-client/logic/logging/Logger';
import { isNativeHubOrigin } from '@hub-client/logic/utils/nativeHubOrigin';

// Stores
import { type Theme, type TimeFormat, useSettings } from '@hub-client/stores/settings';

/**
 * This store is used to exchange messages from global client (parent frame) to hub client (iframe) and the other way around.
 *
 * Before sending and receiving messages is possible, the messagebox needs to be initialised from both sides (parent & hub) which will start a handshake session.
 * If this handshake is ready, the init call will give a Promise after which callbacks can be set for each MessageType.
 *
 * In the next timelime the handshake process is shown:
 *
 * - PARENT:    - Calls `messagebox.init( 'PARENT', 'https://urlofhub' )` which will:
 *              - Add an event listener for messages coming from the hub-client.
 *              - Waits for a 'handshake-start' message from the hub-client.
 *
 * - CHILD:     - Calls `messagebox.init( 'CHILD', 'https://global.pubhubs' )` which will:
 *              - Sends a 'handshake-start' message to the global-client.
 *              - Add an event listener for messages coming from the global client.
 *              - Waits for a 'handshake-ready' message from the global-client.
 *
 * - PARENT:    - Receives the 'handshake-start' message from the hub-client.
 *              - Sends a 'handshake-ready' message to the hub-client.
 *              - Sets internal state so received messages from the hub-client can be processed.
 *              - The `init()` call gives a Promise in which the global-client can set callbacks to certain messagetypes.
 *
 * - CHILD:     - Receices the 'handshake-ready' message from the global-client.
 *              - Sets internal state so received messages from the global-client hub can be processed.
 *              - The `init()` call gives a Promise in which the hub-client can set callbacks to certain messagetypes.
 *
 * Now both clients can send and receive messages to eachother.
 * After a message is received there are some tests done before processing the message:
 *
 * - Is the handshake ready?
 * - Is the message coming from the given url?
 * - Is the message of a known type?
 *
 * If everything is allright, the a callback will be searched for the received messagetype and if it is present, the callback will be called.
 *
 */

/**
 * Origins of the official PubHubs native app shells (Capacitor). Under these shells, global-client runs
 * at a fixed platform origin unrelated to a hub's configured PARENT_URL, so a hub-client CHILD trusts
 * these too, as exact-match origins, same as any other origin check here. On its own origin in the
 * native app (see nativeHubOrigin.ts) a CHILD trusts only these, see startCommunication. Only the CHILD
 * does: the PARENT is given each hub's origin as `url` and matches it exactly.
 *
 * SECURITY: these are deliberately not generic origins like 'http://localhost', which let a local attacker
 * impersonate the native shell and receive a hub's access token — do NOT change this back. On Android,
 * '.invalid' is reserved by RFC 2606 to never be resolvable, so only the app's own WebViewLocalServer can
 * produce 'https://pubhubs-app.invalid' (see capacitor.config.ts). On iOS the host is a real domain (see
 * ios/App/App/PubHubsBridgeViewController.swift), but no web page can have a 'capacitor://' origin: only
 * the app's own WKURLSchemeHandler. Never add the 'https://' origin of the iOS host. If you change either
 * hostname, update its entry below.
 */
const NATIVE_SHELL_ORIGINS = [
	'capacitor://app-shell.pubhubs.net', // iOS (capacitor.config.ts: iosScheme 'capacitor'; hostname set in PubHubsBridgeViewController.swift)
	'https://pubhubs-app.invalid', // Android (capacitor.config.ts: androidScheme 'https', hostname 'pubhubs-app.invalid')
];

const logger = createLogger('MessageBox');

/**
 * Extra handshake data, only used by the native app (see startCommunication).
 *
 * - hubServerUrl: a PARENT sends it along; a CHILD passes its own, and only completes the handshake if
 *   they are the same. In the native app a hub's origin does not pin down which server the hub-client
 *   talks to, as the server url comes in through the iframe's query string.
 * - hubStorageKey: a PARENT sends the key for the hub's own encrypted storage (HubStorage). A CHILD
 *   that gets none (the web) keeps its data in memory.
 */
type HandshakeOptions = {
	hubServerUrl?: string;
	hubStorageKey?: string;
};

/**
 * Content of UnreadMessages: what the notification is about.
 */
type UnreadMessagesContent = {
	kind: 'message' | 'mention' | 'private';
	roomId: string;
	roomName?: string;
};

/**
 * The id of the iframe used to embed the hub's client.
 */
const iframeHubId = 'hub-frame-id';

/**
 * The id of the iframe used for the miniclients in the global bar.
 */
const miniClientId = 'miniclient-frame-id';

/**
 * Messagebox types
 */
enum MessageBoxType {
	Unset = '',
	Child = 'CHILD',
	Parent = 'PARENT',
}

/**
 * Message types
 */
const modalPrefix = 'dialog-modal';
enum MessageType {
	DialogShowModal = modalPrefix + '-show', // Show modal over bar,
	DialogHideModal = modalPrefix + '-hide', // Hide modal over bar

	Sync = 'sync', // CHILD asks for syncing settings etc.
	UnreadMessages = 'unreadmessages', // Hub → global: a new message to show a notification for, see UnreadMessagesContent
	SendHubInformation = 'sendhubinformation', // Let child ask to send the hubinformation
	HubInformation = 'hubinformation', // Sync hub information (name) with hub client.
	Settings = 'settings', // Sync settings
	RoomChange = 'roomchange', // Change to a room - makes it possible to reflect the room in the url
	AddAccessToken = 'addAccessToken', // Hub frame sends a access token for the global client to store in it's /bar/state.
	AddAuthInfo = 'addAuthInfo', // Hub frame sends its access token and userID to store it in the globalSettings object.
	RemoveAccessToken = 'removeAccessToken', // Hub frame sends a message to remove its' access token to the global client.
	BarShow = 'visibilityBar-show', // Show side bar, mostly relevant for mobile where it can be hidden.
	BarHide = 'visibilityBar-hide',
	EventChange = 'eventchange',
	CloseSidebar = 'closesidebar', // Back navigation in the hub client: close an open forum post or sidebar, else scroll back
	BackState = 'backstate', // Hub → global: whether the hub consumes a back action itself (sidebar or forum post open),
	// so the global client can stop its horizontal scroll from swallowing a back swipe the hub will handle
	ContextMenuOpen = 'contextmenu-open', // Hub asks global to show a context menu
	ContextMenuSelect = 'contextmenu-select', // Global sends selected item index back to hub
	ContextMenuClose = 'contextmenu-close', // Global notifies hub that the context menu was dismissed

	ClipboardWrite = 'clipboard-write', // Hub asks global to write text to clipboard (top-level frame has clipboard access; iframes may not)
	ClipboardWriteImage = 'clipboard-write-image', // As ClipboardWrite, for an image blob rather than text
	FileShare = 'file-share', // Hub asks global to hand a file to the OS (native app only, see requestFileShare.ts)

	// Per-hub key-value store persisted in the global client's localStorage.
	// The hub client's own localStorage is unreliable (blocked in third-party
	// iframes on Safari). The hub loads all data on startup, then sends
	// fire-and-forget updates.
	LocalStoreLoad = 'local-store-load', // Hub → global: request all stored key-value pairs
	LocalStoreLoaded = 'local-store-loaded', // Global → hub: response with all pairs
	LocalStoreUpdate = 'local-store-update', // Hub → global: update { key, value }

	// Miniclient unread state mirroring. A miniclient iframe renders one of two
	// inner components: MiniclientIndependent (runs its own MatrixClient and
	// computes unread state locally) or MiniclientLinked (no MatrixClient;
	// mirrors the aggregate state pushed by the currently-active hub client).
	// HubActive tells a miniclient which of the two to mount; each hub's
	// miniclient switches to Linked when its hub becomes the globally active
	// one. This avoids running two sliding syncs per hub and guarantees only
	// one writer to the LocalStore.
	HubActive = 'hub-active', // Parent → miniclient: { active: boolean }; whether the miniclient's hub is the globally active hub.
	AggregateUnreadState = 'aggregate-unread-state', // Hub-client → parent → matching miniclient: { hubId, state: UnreadState }.

	// Account deactivation flow: hub-client requests deactivation via global-client
	// which orchestrates HHPP retrieval and calls the hub's deactivation endpoint.
	RequestDeactivation = 'request-deactivation', // Hub → Global: { accessToken: string }
	DeactivationResult = 'deactivation-result', // Global → Hub: { success: boolean; error?: string }
}

/**
 * A message is an object with:
 *
 *  - type - a MessageType. Only messages with a known type can be send and received. Also a callback can be set to a certain message type.
 *  - content - can be anything
 */
class Message {
	type: MessageType;
	content: unknown;

	constructor(type: MessageType, content: unknown = '') {
		this.type = type;
		this.content = content;
	}
}

/**
 * Handshake state
 */
enum HandshakeState {
	Idle = 'idle',
	Started = 'started',
	Ready = 'ready',
}

/**
 * The messagebox itself
 */
const useMessageBox = defineStore('messagebox', {
	state: () => {
		return {
			inIframe: false, // Is the messagebox inside an iframe? Used to determine if a hub is on its own or inside an iframe of the global client.
			type: MessageBoxType.Unset, // Parent or Child
			receiverUrlMap: new Map<string, string>(), // The id of the iframe mapped to the url to which this messagebox can send and receive messages
			handshakeOptions: new Map<string, HandshakeOptions | Promise<HandshakeOptions>>(), // The id of the iframe mapped to its extra handshake data, see HandshakeOptions
			handshake: new Map<string, HandshakeState>(), // Handshake state
			callbacks: new Map<string, { [index in MessageType]: (message: Message) => void }>(), // List of callbacks per MessageType
			_windowMessageListener: new Map<string, (event: MessageEvent) => void>(), // Event listener, set at init
			_pendingHandshake: new Map<string, (connected: boolean) => void>(), // Resolver of the in-flight startCommunication per id, so a superseded or torn-down one can be settled
		};
	},

	getters: {
		/**
		 * Handshake is ready (true)
		 */
		isReady: (state) => {
			return (id: string): boolean => {
				return state.handshake.get(id) === HandshakeState.Ready;
			};
		},

		/**
		 * If the hub-client is part of global-client (or standalone, in which case no messages are send/received)
		 */
		isConnected(state): boolean {
			return state.type === MessageBoxType.Parent || state.inIframe;
		},
	},

	actions: {
		/**
		 * Initialize an empty messagebox for parent, hub and miniclients.
		 *
		 * @param type MessageBoxType (PARENT|CHILD)
		 */
		init(type: MessageBoxType) {
			this.reset();
			this.type = type;
		},

		/**
		 * The parent needs to perform a handshake with any of the child messageboxes (hub and miniclients),
		 * before communication can take place.
		 *
		 * @param url url of the other side
		 * @param [id='parentFrame'] the iframe id of the other side (the main frame does not have such an id, so the id will then be 'parentFrame')
		 * @param [options] extra handshake data for the native app, see HandshakeOptions. A PARENT may pass a
		 *   promise: it starts listening right away (so the child's first message isn't missed) and only
		 *   waits for the options when it answers. A CHILD must pass a plain object.
		 *
		 * @returns a Promise that resolves true once the handshake is ready. Add callbacks after that.
		 *   Resolves false instead when this handshake is abandoned — superseded by a later
		 *   startCommunication on the same id, or torn down by reset/resetCurrentHub/resetMiniclient —
		 *   in which case the caller must not go on to register callbacks for what is now a stale frame.
		 */
		startCommunication(url: string, id: string = 'parentFrame', options: HandshakeOptions | Promise<HandshakeOptions> = {}): Promise<boolean> {
			// A pending handshake on this id belongs to a frame we are about to stop listening to, so its
			// resolve is unreachable from here on. Settle it as abandoned rather than leaving its caller
			// awaiting forever.
			this.abandonHandshake(id);
			// The main hub iframe keeps its id when the user switches hubs: the new hub's frame must not be
			// taken as ready, nor reach the callbacks set up for the previous hub, before its own handshake.
			// Only for a PARENT: a CHILD sets some callbacks before its handshake on purpose (Miniclient.vue).
			if (this.type === MessageBoxType.Parent) {
				this.handshake.delete(id);
				this.callbacks.delete(id);
			}

			// On its origin in the native app a hub-client only takes the app itself as its parent. The
			// configured url (PARENT_URL) comes in through the iframe's query string there, which whoever
			// embeds the frame chooses: another hub's frame could name itself. Until the app has answered,
			// there is nowhere to send to (see resolveTarget).
			const onNativeHubOrigin = this.type === MessageBoxType.Child && isNativeHubOrigin(window.location.hostname);
			const trustedUrl = onNativeHubOrigin ? undefined : url;

			return new Promise((resolve, reject) => {
				if (trustedUrl === undefined) {
					this.receiverUrlMap.delete(id);
				} else {
					this.receiverUrlMap.set(id, trustedUrl);
				}
				this.handshakeOptions.set(id, options);
				this._pendingHandshake.set(id, resolve);

				// If Child: start handshake with parent
				if (this.inIframe && this.type === MessageBoxType.Child) {
					// The child doesn't yet know if the parent's real origin is the configured `url` or a
					// native-shell origin, so this first, non-sensitive ping broadcasts with targetOrigin '*'.
					// The reply's event.origin is validated below before anything sensitive is sent to it.
					window.parent.postMessage(new Message(MessageType.Sync), '*');
					this.handshake.set(id, HandshakeState.Started);
				}

				// Start listening
				if (this.isConnected) {
					// The main hub iframe reuses one id across hub switches, and a switch does not go
					// through resetCurrentHub. Drop the previous listener here, or every switch leaves
					// another one attached to window, all of them running on every postMessage.
					const previousListener = this._windowMessageListener.get(id);
					if (previousListener) {
						window.removeEventListener('message', previousListener);
					}

					this._windowMessageListener.set(id, (event: MessageEvent) => {
						if (this.type === MessageBoxType.Child) {
							// A CHILD only talks to its parent. In the native app that parent must also be the app
							// itself, not a frame another hub put this one in.
							if (event.source !== window.parent) return;
							if (onNativeHubOrigin && window.parent !== window.top) return;
						}
						const expectedUrl = this.receiverUrlMap.get(id) ?? trustedUrl;
						const originMatchesConfigured =
							expectedUrl !== undefined && filters.removeTrailingSlash(event.origin) === filters.removeTrailingSlash(expectedUrl);
						const originIsTrustedNativeShell = this.type === MessageBoxType.Child && NATIVE_SHELL_ORIGINS.includes(event.origin);

						if (originMatchesConfigured || originIsTrustedNativeShell) {
							// Lock onto the confirmed real origin, so further sensitive messages target it instead of `url`.
							if (!originMatchesConfigured) {
								this.receiverUrlMap.set(id, event.origin);
							}

							const message = new Message(event.data.type, event.data.content);

							const settings = useSettings();
							// Answer to handshake as parent
							if (message.type === MessageType.Sync && this.type === MessageBoxType.Parent) {
								// console.log('<= ' + this.type + ' RECEIVED handshake:', this.receiverUrl);
								void (async () => {
									let handshakeOptions: HandshakeOptions | undefined;
									try {
										handshakeOptions = await this.handshakeOptions.get(id);
									} catch (error) {
										// Answering without them would skip the child's checks, so don't answer.
										logger.error('Could not prepare the handshake; not answering it', { id, error });
										return;
									}
									// Abandoned (superseded or torn down) while the options were being prepared.
									if (this._pendingHandshake.get(id) !== resolve) return;
									this.sendMessage(
										new Message(MessageType.Settings, {
											theme: settings.theme as Theme,
											timeformat: settings.timeformat as TimeFormat,
											language: settings.language,
											isNativeApp: settings.isNativeApp,
											isNativeDebugApp: settings.isNativeDebugApp,
											hubServerUrl: handshakeOptions?.hubServerUrl,
											hubStorageKey: handshakeOptions?.hubStorageKey,
										}),
										id,
									);

									this.handshake.set(id, HandshakeState.Ready);
									this._pendingHandshake.delete(id);
									resolve(true);
								})();
							}

							// Answer to handshake as child
							else if (message.type === MessageType.Settings && this.type === MessageBoxType.Child) {
								// console.log('=> ' + this.type + ' RECEIVED', HandshakeState.Ready);

								const settingsContent = message.content as {
									theme: Theme;
									timeformat: TimeFormat;
									language: string;
									isNativeApp?: boolean;
									isNativeDebugApp?: boolean;
									hubServerUrl?: string;
									hubStorageKey?: string;
								};
								// In the native app a hub's origin does not pin down its server, so there only the
								// handshake reply, which names the server, completes the handshake. A settings change
								// is sent to every frame and can arrive first: it carries no server, and is left for
								// the reply, which brings the current settings as well.
								if (!this.isReady(id) && settingsContent.hubServerUrl === undefined && isNativeHubOrigin(window.location.hostname)) {
									return;
								}
								if (settingsContent.hubServerUrl !== undefined) {
									const ownOptions = this.handshakeOptions.get(id);
									const ownHubServerUrl = ownOptions && !('then' in ownOptions) ? ownOptions.hubServerUrl : undefined;
									if (
										ownHubServerUrl === undefined ||
										filters.removeTrailingSlash(ownHubServerUrl) !== filters.removeTrailingSlash(settingsContent.hubServerUrl)
									) {
										logger.error('Handshake refused: the parent expects a different hub server', {
											expected: settingsContent.hubServerUrl,
											own: ownHubServerUrl,
										});
										return;
									}
								}
								settings.setTheme(settingsContent.theme);
								settings.setTimeFormat(settingsContent.timeformat);
								settings.setLanguage(settingsContent.language);
								// Only the parent can tell: Capacitor's platform-detection bridge isn't exposed inside this iframe.
								settings.setIsNativeApp(settingsContent.isNativeApp ?? false);
								settings.setIsNativeDebugApp(settingsContent.isNativeDebugApp ?? false);
								// Later Settings messages (settings changes) carry no key; only the handshake opens storage.
								if (!this.isReady(id)) {
									if (settingsContent.hubStorageKey) {
										void hubStorage.open(settingsContent.hubStorageKey);
									} else {
										hubStorage.disable();
									}
								}
								this.handshake.set(id, HandshakeState.Ready);
								this._pendingHandshake.delete(id);
								resolve(true);
							}

							// Normal message was received and is of a known message type
							else if (Object.values(MessageType).includes(message.type)) {
								this.receivedMessage(message, id);
							}
						}
					});

					const listener = this._windowMessageListener.get(id);
					if (listener) {
						window.addEventListener('message', listener);
					}
				} else {
					this._pendingHandshake.delete(id);
					reject(new Error('Messagebox is not connected'));
				}
			});
		},

		/**
		 * Settle a still-pending startCommunication for this id as abandoned, so whoever is awaiting it
		 * stops instead of hanging on a frame we no longer listen to. No-op when there is none.
		 */
		abandonHandshake(id: string) {
			const pending = this._pendingHandshake.get(id);
			if (!pending) return;
			this._pendingHandshake.delete(id);
			pending(false);
		},

		/**
		 * Resets the messagebox. Messages can't be send or received anymore.
		 */
		reset() {
			this.receiverUrlMap.forEach((_, id) => {
				const listener = this._windowMessageListener.get(id);
				if (listener) {
					window.removeEventListener('message', listener);
				}
			});
			[...this._pendingHandshake.keys()].forEach((id) => this.abandonHandshake(id));
			this._windowMessageListener.clear();
			this.inIframe = globalThis.self !== window.top;
			this.type = MessageBoxType.Unset;
			this.receiverUrlMap.clear();
			this.handshakeOptions.clear();
			this.handshake.clear();
			this.callbacks.clear();
		},

		/**
		 * Resets the values for the hub that is currently opened in the iframe.
		 * Messages to and from this hub cannot be sent or received anymore, while messages to and from
		 * the miniclient iframes (for the pinned hubs in the global bar) can still be sent and received.
		 */
		resetCurrentHub() {
			const hubListener = this._windowMessageListener.get(iframeHubId);
			if (hubListener) {
				window.removeEventListener('message', hubListener);
			}
			this.abandonHandshake(iframeHubId);
			this._windowMessageListener.delete(iframeHubId);
			this.receiverUrlMap.delete(iframeHubId);
			this.handshakeOptions.delete(iframeHubId);
			this.handshake.delete(iframeHubId);
			this.callbacks.delete(iframeHubId);
		},

		resetMiniclient(id: string) {
			const fullMiniclientId = miniClientId + '_' + id;
			const miniclientListener = this._windowMessageListener.get(fullMiniclientId);
			if (miniclientListener) {
				window.removeEventListener('message', miniclientListener);
			}
			this.abandonHandshake(fullMiniclientId);
			this._windowMessageListener.delete(fullMiniclientId);
			this.receiverUrlMap.delete(fullMiniclientId);
			this.handshakeOptions.delete(fullMiniclientId);
			this.handshake.delete(fullMiniclientId);
			this.callbacks.delete(fullMiniclientId);
		},

		/**
		 * Depending on which client, resolve the target window.
		 * @param [id='parentFrame'] the id of the target window that needs to be resolved
		 * @ignore
		 */
		resolveTarget(id: string = 'parentFrame') {
			const target = {} as { [id: string]: { window: Window; receiverUrl: string } };
			if (this.type === MessageBoxType.Child) {
				const receiverUrl = this.receiverUrlMap.get(id);
				if (receiverUrl) {
					target[id] = { window: window.parent, receiverUrl };
				}
			} else if (id === 'parentFrame') {
				// If the id is 'parentFrame' and the messagebox is of type PARENT, the message needs to be sent to all receivers that are connected with the PARENT.
				this.receiverUrlMap.forEach((receiverUrl, idFromMap) => {
					const el: HTMLIFrameElement | null = document.querySelector('iframe#' + idFromMap);
					if (el !== null && el.contentWindow !== null && el.contentWindow !== undefined) {
						target[idFromMap] = { window: el.contentWindow, receiverUrl };
					}
				});
			} else {
				const el: HTMLIFrameElement | null = document.querySelector('iframe#' + id);
				if (el !== null && el.contentWindow !== null && el.contentWindow !== undefined) {
					const receiverUrl = this.receiverUrlMap.get(id);
					if (receiverUrl) {
						target[id] = { window: el.contentWindow, receiverUrl };
					}
				}
			}
			return target;
		},

		/**
		 * Send a message
		 *
		 * @param message Message
		 * @param [id='parentFrame'] the id of the target that the message needs to be sent to
		 */
		sendMessage(message: Message, id: string = 'parentFrame') {
			if (this.isConnected) {
				const target = this.resolveTarget(id);
				for (const id in target) {
					// console.log('=> ' + this.type + ' SEND', message, target[id].receiverUrl);
					target[id].window.postMessage(message, target[id].receiverUrl);
				}
			}
		},

		/**
		 * Called when a valid message is received
		 * It will call the callback that is set for the MessageType
		 *
		 * @param message Message
		 * @param id id of iframe that the message was received from
		 */
		receivedMessage(message: Message, id: string) {
			if (this.isReady(id)) {
				const callbacks = this.callbacks.get(id);
				const callback = callbacks ? callbacks[message.type] : undefined;
				// console.log('<= ' + this.type + ' RECEIVED', message, id, callback);
				if (callback) {
					callback(message);
				}
			}
		},

		/**
		 * Add a callback to a given MessageType. The callback will be called after that MessageType has been received with the message.
		 *
		 * @param id id of the iframe that the callback belongs to
		 * @param type MessageType
		 * @param callback Function(message)
		 */
		addCallback(id: string, type: MessageType, callback: (message: Message) => void) {
			let callbacksList = this.callbacks.get(id);
			callbacksList ??= {} as { [index in MessageType]: (message: Message) => void };
			callbacksList[type] = callback;
			this.callbacks.set(id, callbacksList);
		},

		/**
		 * Remove a callback
		 *
		 * @param id id of the iframe that the callback belongs to
		 * @param type MessageType
		 */
		removeCallback(id: string, type: MessageType) {
			let callbacksList = this.callbacks.get(id);
			callbacksList ??= {} as { [index in MessageType]: (message: Message) => void };
			delete callbacksList[type];
			this.callbacks.set(id, callbacksList);
		},
	},
});

export {
	iframeHubId,
	miniClientId,
	Message,
	MessageBoxType,
	MessageType,
	NATIVE_SHELL_ORIGINS,
	useMessageBox,
	type HandshakeOptions,
	type UnreadMessagesContent,
};

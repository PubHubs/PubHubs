// Logic
import { trackCallMembers } from '@hub-client/logic/core/trackCallMembers';
import { createLogger } from '@hub-client/logic/logging/Logger';
import { MainRoomSubscription, RoomLists, SyncProfile, makeMainRoomSubscriptionName, roomListsForProfile } from '@hub-client/logic/matrix.logic.js';

// Models
import { MESSAGE_NOTIFICATION_INTERVAL_MS, MatrixType, RelationType, SlidingSyncOptions, SystemDefaults } from '@hub-client/models/constants';
import { isVisibleEvent } from '@hub-client/models/events/isVisibleEvent';
import {
	ClientPrefix,
	Direction,
	type EventTimelineSet,
	EventType,
	type Filter,
	HttpApiEvent,
	type ICreateRoomOpts,
	type IMentions,
	type IPushRule,
	type ISearchResults,
	type ISendEventResponse,
	type IStateEvent,
	type MSC3575List,
	type MSC3575RoomData,
	type MSC3575SlidingSyncResponse,
	type MatrixClient,
	type MatrixEvent,
	type MatrixRTCSession,
	type Room as MatrixRoom,
	type User as MatrixUser,
	Method,
	type PushRuleKind,
	ReceiptType,
	RoomEvent,
	type RoomMessageEventContent,
	SlidingSync,
	SlidingSyncEvent,
	SlidingSyncState,
	type StateEvents,
	type TimelineEvents,
} from '@hub-client/models/matrix/TMatrix';
import { RoomType, showsUnreadState } from '@hub-client/models/rooms/TBaseRoom';
import { DirectRooms } from '@hub-client/models/rooms/TBaseRoom';

// Stores
import { Message, MessageType, type UnreadMessagesContent, useMessageBox } from '@hub-client/stores/messagebox';
import { useRooms } from '@hub-client/stores/rooms';
import { useUser } from '@hub-client/stores/user';

const logger = createLogger('Sync');

/**
 * Service for the Matrix client
 */
class MatrixService {
	private slidingSync: SlidingSync | null = null;
	private subscribedRooms: Map<string, string> = new Map<string, string>(); // TODO: Move to store

	// TODO: Use room composable instead
	private roomsStore = useRooms();

	private roomsCount: number = 0; // number of rooms returned by sliding sync
	private roomsUpperRange: number = SystemDefaults.mainRoomListRange; // current number of the upper range of the roomlist
	private initialRoomLoading: boolean = true; // Are we fetching the first roomlist with only memberdata? (vs the main roomlist with all data)
	private isReauthenticating: boolean = false; // Prevents multiple re-authentication attempts
	private roomListKeys = roomListsForProfile(SyncProfile.Full); // which pair of lists this sync runs through
	private syncStartedAt: number = 0; // events from before this were not new to the user when the sync started
	private lastNotifiedAt: number = 0;

	/**
	 * Construct a MatrixService instance.
	 *
	 * @param client - MatrixClient to set on the service at construction time
	 */
	constructor(private client: MatrixClient) {}

	// #region Sliding Sync

	/**
	 * Check if the Sliding Sync is running.
	 *
	 * @returns Whether the Sliding Sync is running
	 */
	hasActiveSync(): boolean {
		return this.slidingSync !== null;
	}

	/**
	 * Start the Sliding Sync.
	 *
	 * @throws {Error} If the client is not provided
	 * @throws {Error} If the SlidingSyncService fails to start
	 */
	async startSync(profile: SyncProfile = SyncProfile.Full) {
		if (!this.client) throw new Error('Matrix client required');
		if (this.slidingSync) throw new Error('SlidingSync already started');

		logger.info(`Starting Sliding Sync (${profile})`);

		this.roomListKeys = roomListsForProfile(profile);
		const initialRoomList = RoomLists.get(this.roomListKeys.initial);
		if (!initialRoomList) throw new Error('Initial room list configuration not found');
		const initialRoomListFilter = new Map<string, MSC3575List>([[SlidingSyncOptions.roomList, initialRoomList]]);

		this.slidingSync = new SlidingSync(this.client.baseUrl, initialRoomListFilter, { timeline_limit: 100 }, this.client, SystemDefaults.syncIntervalMS);

		// Attach event handlers
		this.slidingSync.on(SlidingSyncEvent.Lifecycle, this.handleLifecycleEvent);
		this.slidingSync.on(SlidingSyncEvent.RoomData, this.handleRoomDataEvent);

		// Trigger Vue reactivity for unread badges when timeline events arrive or receipts change.
		this.client.on(RoomEvent.Timeline, this.roomUnreadNotifications);
		this.client.on(RoomEvent.Receipt, this.roomUnreadNotifications);

		this.syncStartedAt = Date.now();
		this.client.on(RoomEvent.Timeline, this.notifyNewMessage);

		// Handle session logout (401 with M_UNKNOWN_TOKEN) - trigger re-authentication
		this.client.on(HttpApiEvent.SessionLoggedOut, this.handleSessionLoggedOut);

		try {
			// Pass our SlidingSync instance to startClient so the SDK creates a SlidingSyncSdk
			// wrapper that registers extensions (to-device, account data, typing, receipts) natively,
			// eliminating the old /v3/sync loop entirely. SlidingSyncSdk calls slidingSync.start() internally.
			await this.client.startClient({ slidingSync: this.slidingSync!, lazyLoadMembers: true, threadSupport: true, includeArchivedRooms: false });
			this.client.matrixRTC.start();

			logger.info('Sliding Sync started');
		} catch (err) {
			logger.error('Failed to start the Sliding Sync', { err });
			this.stopSync();
			throw err;
		}
	}

	/**
	 * Stop the Sliding Sync service.
	 *
	 * @throws {Error} If removing listeners failed
	 * @throws {Error} If stopping the Sliding Sync service failed
	 */
	stopSync() {
		if (!this.slidingSync) return;

		logger.info('Stopping Sliding Sync');

		// Attempt to remove listeners of the Sliding Sync
		try {
			this.slidingSync.off(SlidingSyncEvent.Lifecycle, this.handleLifecycleEvent);
			this.slidingSync.off(SlidingSyncEvent.RoomData, this.handleRoomDataEvent);
		} catch (err) {
			logger.warn('Failed to remove listeners from the Sliding Sync', {
				err,
			});
			throw err;
		}

		// Attempt to stop the Sliding Sync service
		try {
			this.slidingSync.stop();
		} catch (err) {
			logger.warn('Failed to stop the Sliding Sync', {
				err,
			});
			throw err;
		}

		this.slidingSync = null;
		this.subscribedRooms.clear();

		try {
			if (this.client) {
				this.client.stopClient();
				logger.info('Matrix client stopped');
			}
		} catch (err) {
			logger.warn('Failed to stop Matrix client', { err });
		}

		logger.info('Sliding Sync stopped');
	}

	/**
	 * Switch the list of sliding sync after collecting the initial roomslist
	 * When there are more rooms than the current upperRange: increase it to wait for the next load of rooms
	 */
	private SetRoomSlidingSync() {
		const mainRoomList = RoomLists.get(this.roomListKeys.main);
		if (!mainRoomList) return;
		mainRoomList.ranges[0][1] = this.roomsUpperRange;

		// change sliding sync to current mainRoomlist and the allRoomList
		this.slidingSync?.setList(SlidingSyncOptions.roomList, mainRoomList);

		// increase the upperrange for the next time
		if (this.roomsUpperRange < this.roomsCount) {
			this.roomsUpperRange += SystemDefaults.mainRoomListRange;
		}
	}

	/**
	 * Add a subscription to a room to the Sliding Sync and starts syncing
	 *
	 * @params roomId - The id of the room to subscribe to
	 *
	 * @throws {Error} If subscribing to the room failed
	 */
	addRoomSubscription(roomId: string): string | undefined {
		if (!this.slidingSync) {
			logger.error(`Cannot add room subscription for ${roomId}. There is no active sync`, { roomId });
			return undefined;
		}

		const timeLineKey = makeMainRoomSubscriptionName(roomId);

		try {
			// When subscribing to multiple rooms
			// this.slidingSync.addCustomSubscription(timeLineKey, MainRoomSubscription);
			// this.subscribedRooms.set(roomId, timeLineKey);
			// this.slidingSync.useCustomSubscription(roomId, timeLineKey);
			// this.slidingSync.modifyRoomSubscriptions(new Set(this.subscribedRooms.keys()));

			// Subscribe only to one room
			this.slidingSync.addCustomSubscription(timeLineKey, MainRoomSubscription);
			this.slidingSync.useCustomSubscription(roomId, timeLineKey);
			this.slidingSync.modifyRoomSubscriptions(new Set([roomId]));

			logger.info(`Added room subscription for ${roomId} with timeline key ${timeLineKey}`, { roomId, timeLineKey });

			return timeLineKey;
		} catch (err) {
			logger.error(`Failed to subscribe to ${roomId}`, { roomId, err });
			throw err;
		}
	}

	// #endregion

	// #region Event handlers

	/**
	 * Handles session logout events from the Matrix SDK.
	 * This occurs when the server returns 401 with M_UNKNOWN_TOKEN, indicating the access token is invalid.
	 * Triggers re-authentication by notifying the global client to remove the token.
	 */
	private handleSessionLoggedOut = () => {
		// Prevent multiple re-authentication attempts
		if (this.isReauthenticating) return;
		this.isReauthenticating = true;

		logger.warn('Session logged out - access token is invalid, triggering re-authentication');
		this.stopSync();
		useMessageBox().sendMessage(new Message(MessageType.RemoveAccessToken));
	};

	/**
	 * Creates a promise from joining a room and putting it in the roomsStore
	 *
	 * @param roomId - Id of the room to join
	 * @param roomType - Type of the room to join
	 * @param roomName - Tame of the room to join
	 */
	private async getJoinRoomPromise(roomId: string, roomType: string, roomName: string, required_state: IStateEvent[]): Promise<void> {
		return this.roomsStore.updateRoomList({
			roomId: roomId,
			roomType: roomType,
			name: roomName,
			stateEvents: required_state,
			isHidden: false,
			unreadState: 'unknown',
		});
	}

	/**
	 * Handles lifeCycle events from the sync: roomData
	 * For now there is no pagination in the rooms.
	 * If we want to implement that, see for instance: https://github.com/element-hq/element-web/blob/bb582fa8f3c859a2b7430ee70c5ea9a69c4910c8/src/SlidingSyncManager.ts#L339 the startspidering method
	 *
	 * @param state - Sliding sync state
	 * @param response - Response coming from sync
	 */
	private handleLifecycleEvent = async (state: SlidingSyncState | null, response: MSC3575SlidingSyncResponse | null): Promise<void> => {
		try {
			const currentUser = useUser();
			if (state !== SlidingSyncState.Complete) return;

			this.roomsCount = response?.lists.roomList.count ?? 0;
			const roomList = response?.rooms ?? {};

			const joinPromises: Promise<void>[] = [];

			for (const [roomId, roomData] of Object.entries(roomList)) {
				// Get the latest roommember info from the required state, sorted on timestamp. This should be join if the user is still joined
				const latestRoomMemberInfo = roomData.required_state
					?.filter((x) => x.type === EventType.RoomMember && x.state_key === currentUser.userId)
					.sort((a, b) => b.origin_server_ts - a.origin_server_ts)[0];

				// The roomlist is initially send twice: on sync start and later during the sync
				// Only handle the join when the room is not joined yet
				// Skip rooms where the user has left or been banned — the sync may still include them briefly after leaving
				if (latestRoomMemberInfo?.content.membership === 'leave' || latestRoomMemberInfo?.content.membership === 'ban') {
					continue;
				}
				// After the leave check: a left room's member events are frozen at the time of leaving and would overwrite newer profiles.
				void currentUser.loadFromSlidingSync(roomData);

				// Checks for filtering out broken rooms. (isPendingInvite && hasName)
				const isPendingInvite = roomData.invite_state !== undefined;
				const hasName = !!(roomData.name || this.roomsStore.roomList.find((r) => r.roomId === roomId)?.name);
				if (!isPendingInvite && hasName && !(this.roomsStore.rooms[roomId] && latestRoomMemberInfo?.content.membership === MatrixType.Join)) {
					// Sliding sync sends delta required_state, so the create event may be absent on subsequent updates.
					// Fall back to the already-stored room type to avoid overwriting a DM type with the default.
					const storedRoomType = this.roomsStore.roomList.find((r) => r.roomId === roomId)?.roomType;
					const roomType =
						roomData.required_state.find((x) => x.type === EventType.RoomCreate)?.content?.type ?? storedRoomType ?? RoomType.PH_MESSAGES_DEFAULT;
					joinPromises.push(this.getJoinRoomPromise(roomId, roomType, roomData.name, roomData.required_state));
				}

				// Get the invite state
				// Auto-join DM invites so the user can immediately see messages
				const inviteState = roomData.invite_state;
				if (inviteState) {
					const roomType = inviteState.find((x) => x.type === EventType.RoomCreate)?.content?.type;
					const roomName = inviteState.find((x) => x.type === EventType.RoomName)?.content?.name;
					if (DirectRooms.includes(roomType) && roomName) {
						const invites = inviteState.filter(
							(x) =>
								x.type === EventType.RoomMember &&
								x.state_key === currentUser.userId &&
								x.content?.[MatrixType.MemberShip] === MatrixType.Invite,
						);
						invites.forEach(() => {
							// Actually join the room to accept the invite
							// Extract server from room ID (e.g., "!abc:server.com" -> "server.com")
							const serverName = roomId.split(':')[1];
							joinPromises.push(
								this.client
									.joinRoom(roomId, { viaServers: serverName ? [serverName] : undefined })
									.then(() => {
										return this.getJoinRoomPromise(roomId, roomType, roomName, roomData.required_state);
									})
									// Contain the failure to this one room: these promises are awaited together, and a
									// rejection would skip marking the rooms as loaded, leaving the client stuck on its
									// loading state over a single unjoinable invite (a rate limit, a forgotten room).
									.catch((err) => {
										logger.error('Could not accept direct message invite', { roomId, err });
									}),
							);
						});
					}
				}
			}

			await Promise.all(joinPromises);
			if (this.initialRoomLoading) {
				this.initialRoomLoading = false;
				this.roomsStore.setRoomsLoaded(true);
			}
			this.SetRoomSlidingSync(); // Sets the correct sliding sync for the room
		} catch (err) {
			logger.error('Lifecycle handler failed', { err });
			throw err;
		}
	};

	/**
	 * Loads roomdata from sync into the room
	 *
	 * @param roomId - Room id
	 * @param roomData - RoomData as from the sync
	 */
	private handleRoomDataEvent = (roomId: string, roomData: MSC3575RoomData) => {
		try {
			this.roomsStore.loadFromSlidingSync(roomId, roomData);
		} catch (err) {
			logger.error('RoomData handler failed', { roomId, err });
		}
	};

	/**
	 * Triggers Vue reactivity for unread badge updates.
	 * Called on RoomEvent.Timeline (new messages) and RoomEvent.Receipt (read receipts).
	 * The arrow function preserves `this` when called from the client event emitter.
	 *
	 * Receipts are filtered to only those involving the current user: Room.unreadState()
	 * consults only our own receipt, so other users' receipts cannot change our state and
	 * recomputing on them is wasted work.
	 */
	private roomUnreadNotifications = (event: MatrixEvent, room?: MatrixRoom) => {
		const roomId = room?.roomId ?? event.getRoomId();
		if (!roomId) return;
		if (event.getType() === EventType.Receipt && !this.receiptIncludesCurrentUser(event)) return;
		this.roomsStore?.notifyUnreadCountChanged(roomId);
	};

	/**
	 * Ask the global client for a notification when someone else posts a new message.
	 */
	private notifyNewMessage = (event: MatrixEvent, room: MatrixRoom | undefined, toStartOfTimeline: boolean | undefined) => {
		if (toStartOfTimeline || !room || event.getTs() < this.syncStartedAt) return;
		const me = this.client.getUserId();
		if (!me || event.getSender() === me) return;

		const roomType = room.getType();
		const mentioned = this.mentionsUser(event, me);
		if (!mentioned && (!isVisibleEvent(event.event, me) || !showsUnreadState(roomType))) return;

		let content: UnreadMessagesContent;
		if (DirectRooms.includes(roomType as RoomType)) {
			// No room name: that of a private room is not meant for display.
			content = { kind: 'private', roomId: room.roomId };
		} else if (mentioned) {
			content = { kind: 'mention', roomId: room.roomId, roomName: room.name };
		} else {
			if (Date.now() - this.lastNotifiedAt < MESSAGE_NOTIFICATION_INTERVAL_MS) return;
			content = { kind: 'message', roomId: room.roomId, roomName: room.name };
		}

		this.lastNotifiedAt = Date.now();
		useMessageBox().sendMessage(new Message(MessageType.UnreadMessages, content));
	};

	/**
	 * Whether a message mentions the user. Edits are left out: they repeat the mentions of the
	 * message they change.
	 */
	private mentionsUser(event: MatrixEvent, userId: string): boolean {
		if (event.getType() !== EventType.RoomMessage || event.getRelation()?.rel_type === RelationType.Replace) return false;
		const mentions = event.getContent()['m.mentions'] as IMentions | undefined;
		return !!mentions?.user_ids?.includes(userId);
	}

	private receiptIncludesCurrentUser(event: MatrixEvent): boolean {
		const me = this.client.getUserId();
		if (!me) return false;
		// m.receipt content shape: { [eventId]: { [receiptType]: { [userId]: { ts, ... } } } }
		// See https://spec.matrix.org/v1.18/client-server-api/#receipts
		const content = event.getContent() as Record<string, Record<string, Record<string, unknown>> | undefined> | undefined;
		if (!content) return false;
		for (const eventId in content) {
			const eventReceipts = content[eventId];
			if (!eventReceipts) continue;
			for (const receiptType in eventReceipts) {
				if (me in (eventReceipts[receiptType] ?? {})) return true;
			}
		}
		return false;
	}

	// #endregion

	// #region Client

	get userId(): string | null {
		return this.client.getUserId();
	}

	get deviceId(): string | null {
		return this.client.getDeviceId();
	}

	/** Call keys are only shared with devices the encryption layer knows; see trackCallMembers. */
	async trackCallMembers(userIds: string[]): Promise<void> {
		await trackCallMembers(this.client, userIds);
	}

	get baseUrl(): string {
		return this.client.baseUrl;
	}

	makeTxnId(): string {
		return this.client.makeTxnId();
	}

	getProfileInfo(userId: string) {
		return this.client.getProfileInfo(userId);
	}

	getUser(userId: string): MatrixUser | null {
		return this.client.getUser(userId);
	}

	async searchUserDirectory(term: string) {
		return (await this.client.searchUserDirectory({ term })).results;
	}

	async setDisplayName(name: string): Promise<void> {
		await this.client.setDisplayName(name);
	}

	async setAvatarUrl(url: string): Promise<void> {
		await this.client.setAvatarUrl(url);
	}

	isSynapseAdministrator(): Promise<boolean> {
		return this.client.isSynapseAdministrator();
	}

	/** Direct API call: getExtendedProfileProperty caches every profile in IndexedDB forever, so later edits would never show. */
	getProfileProperty(userId: string, key: string): Promise<Record<string, unknown>> {
		const path = `/profile/${encodeURIComponent(userId)}/${encodeURIComponent(key)}`;
		return this.client.http.authedRequest<Record<string, unknown>>(Method.Get, path, undefined, undefined, { prefix: ClientPrefix.V3 });
	}

	async setProfileProperty(key: string, value: unknown): Promise<void> {
		await this.client.setExtendedProfileProperty(key, value);
	}

	// #endregion

	// #region Rooms

	get rooms(): MatrixRoom[] {
		return this.client.getRooms();
	}

	getRoom(roomId: string): MatrixRoom | null {
		return this.client.getRoom(roomId);
	}

	async getJoinedRoomIds(): Promise<string[]> {
		return (await this.client.getJoinedRooms()).joined_rooms;
	}

	async getJoinedMemberIds(roomId: string): Promise<string[]> {
		return Object.keys((await this.client.getJoinedRoomMembers(roomId)).joined);
	}

	getPublicRooms(limit: number, since?: string) {
		return this.client.publicRooms({ limit, since });
	}

	/** Joining is a no-op when already a member; storing makes sure the client knows the room. */
	async joinRoom(roomId: string): Promise<MatrixRoom> {
		const room = await this.client.joinRoom(roomId);
		this.client.store.storeRoom(room);
		return room;
	}

	createRoom(options: ICreateRoomOpts): Promise<{ room_id: string }> {
		return this.client.createRoom(options);
	}

	async leaveRoom(roomId: string): Promise<void> {
		await this.client.leave(roomId);
	}

	async invite(roomId: string, userId: string, reason?: string): Promise<void> {
		await this.client.invite(roomId, userId, reason);
	}

	async kick(roomId: string, userId: string, reason?: string): Promise<void> {
		await this.client.kick(roomId, userId, reason);
	}

	async ban(roomId: string, userId: string, reason?: string): Promise<void> {
		await this.client.ban(roomId, userId, reason);
	}

	async unban(roomId: string, userId: string): Promise<void> {
		await this.client.unban(roomId, userId);
	}

	setRoomName(roomId: string, name: string) {
		return this.client.setRoomName(roomId, name);
	}

	async setRoomTopic(roomId: string, topic: string): Promise<void> {
		await this.client.setRoomTopic(roomId, topic);
	}

	getStateEvent(roomId: string, eventType: string) {
		return this.client.getStateEvent(roomId, eventType, '');
	}

	sendStateEvent<K extends keyof StateEvents>(roomId: string, eventType: K, content: StateEvents[K]): Promise<ISendEventResponse> {
		return this.client.sendStateEvent(roomId, eventType, content, '');
	}

	async setPowerLevel(roomId: string, userId: string, powerLevel: number) {
		await this.client.setPowerLevel(roomId, userId, powerLevel);
	}

	/** Content is typed loosely: PubHubs uses custom account data types the SDK types don't know. */
	async setRoomAccountData(roomId: string, eventType: string, content: object): Promise<void> {
		await this.client.setRoomAccountData(roomId, eventType as never, content as never);
	}

	getRoomSession(room: MatrixRoom): MatrixRTCSession {
		return this.client.matrixRTC.getRoomSession(room);
	}

	// #endregion

	// #region Events

	createMessagesRequest(roomId: string, from: string | null, limit: number, dir: Direction, filter?: Filter) {
		return this.client.createMessagesRequest(roomId, from, limit, dir, filter);
	}

	getEventMapper() {
		return this.client.getEventMapper();
	}

	getEventTimeline(timelineSet: EventTimelineSet, eventId: string) {
		return this.client.getEventTimeline(timelineSet, eventId);
	}

	relations(roomId: string, eventId: string, relationType: string, from?: string, eventType?: string) {
		return this.client.relations(roomId, eventId, relationType, eventType ?? null, { dir: Direction.Backward, from });
	}

	fetchRoomEvent(roomId: string, eventId: string) {
		return this.client.fetchRoomEvent(roomId, eventId);
	}

	/** Content is typed loosely: PubHubs sends many custom message types the SDK types don't know. */
	sendMessage(roomId: string, content: object, threadId: string | null = null): Promise<ISendEventResponse> {
		return this.client.sendMessage(roomId, threadId, content as RoomMessageEventContent);
	}

	sendEvent(roomId: string, eventType: string, content: object): Promise<ISendEventResponse> {
		return this.client.sendEvent(roomId, eventType as keyof TimelineEvents, content as TimelineEvents[keyof TimelineEvents]);
	}

	async redactEvent(roomId: string, eventId: string, reason?: string): Promise<void> {
		await this.client.redactEvent(roomId, eventId, undefined, { reason });
	}

	/** Direct API call, since the SDK's sendReceipt uses event.getRoomId() which may be undefined. */
	async sendPrivateReceipt(roomId: string, eventId: string, threadId: string = 'main'): Promise<void> {
		const path = `/rooms/${encodeURIComponent(roomId)}/receipt/${encodeURIComponent(ReceiptType.ReadPrivate)}/${encodeURIComponent(eventId)}`;
		await this.client.http.authedRequest(Method.Post, path, undefined, { thread_id: threadId });
	}

	reportEvent(roomId: string, eventId: string, score: number, reason: string) {
		return this.client.reportEvent(roomId, eventId, score, reason);
	}

	searchRoomEvents(term: string, roomId: string): Promise<ISearchResults> {
		return this.client.searchRoomEvents({ term, filter: { rooms: [roomId], limit: 100 } });
	}

	backPaginateRoomEventsSearch(searchResults: ISearchResults): Promise<ISearchResults> {
		return this.client.backPaginateRoomEventsSearch(searchResults);
	}

	// #endregion

	async addPushRule(kind: PushRuleKind, ruleId: string, pushrule: IPushRule) {
		await this.client.addPushRule('global', kind, ruleId, pushrule);
	}

	async deletePushRule(kind: PushRuleKind, ruleId: string) {
		await this.client.deletePushRule('global', kind, ruleId);
	}
}

// #region Singletons

let matrixService: MatrixService | null = null;

/**
 * (Re)initializes the MatrixService singleton with a Matrix client. If there
 * is already an instance (e.g. the miniclient previously ran a sync that has
 * since been stopped), the previous instance is discarded and replaced with a
 * fresh one wrapping the new client. Callers must have called stopSync on the
 * previous instance first — this is enforced by throwing if the existing
 * instance is still actively syncing.
 *
 * @param client - The Matrix client instance
 * @returns The initialized MatrixService singleton
 * @throws {Error} If a previous MatrixService is still actively syncing
 */
const initMatrixService = (client: MatrixClient) => {
	if (matrixService && matrixService.hasActiveSync()) {
		throw new Error('initMatrixService called while the previous instance is still syncing; call stopSync first');
	}
	matrixService = new MatrixService(client);
	return matrixService;
};

/**
 * Retrieves the MatrixService singleton instance.
 * Must be called after `initMatrixService`.
 *
 * @returns The MatrixService singleton
 */
const useMatrixService = (): MatrixService => {
	if (!matrixService) throw new Error('MatrixService not initialized.');
	return matrixService;
};

/** False before login, when there is no client yet. */
const hasMatrixService = (): boolean => matrixService !== null;

// #endregion

// Exports
export { MatrixService, hasMatrixService, initMatrixService, useMatrixService };

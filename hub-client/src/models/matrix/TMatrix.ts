// The only module that imports matrix-js-sdk; enforced by no-restricted-imports in eslint.config.js
export {
	ClientPrefix,
	ConditionKind,
	ContentHelpers,
	Direction,
	EventStatus,
	EventTimeline,
	EventTimelineSet,
	EventType,
	Filter,
	HttpApiEvent,
	IndexedDBStore,
	KnownMembership,
	MatrixClient,
	MatrixError,
	MatrixEvent,
	MemoryStore,
	Method,
	MsgType,
	NotificationCountType,
	Preset,
	PushRuleActionName,
	PushRuleKind,
	ReceiptType,
	Room,
	RoomEvent,
	RoomMember,
	SearchResult,
	Thread,
	ThreadEvent,
	User as User,
	Visibility,
	createClient,
} from 'matrix-js-sdk';
export type {
	IContent,
	ICreateClientOpts,
	ICreateRoomOpts,
	IEvent,
	IEventRelation,
	IMentions,
	IPushRule,
	IRoomEvent,
	ISearchResults,
	ISendEventResponse,
	IStateEvent,
	IThreadBundledRelationship,
	IUnsigned,
} from 'matrix-js-sdk';
export type { EncryptedFile, FileInfo, ImageInfo } from 'matrix-js-sdk/lib/@types/media';
export type { CachedReceipt, WrappedReceipt } from 'matrix-js-sdk/lib/@types/read_receipts';
export type {
	RoomCanonicalAliasEventContent,
	RoomCreateEventContent,
	RoomHistoryVisibilityEventContent,
	RoomJoinRulesEventContent,
	RoomMemberEventContent,
	RoomNameEventContent,
	RoomPowerLevelsEventContent,
	RoomTopicEventContent,
} from 'matrix-js-sdk/lib/@types/state_events';
export { MatrixRTCSession, MatrixRTCSessionEvent } from 'matrix-js-sdk/lib/matrixrtc/MatrixRTCSession';
export {
	MSC3575_STATE_KEY_LAZY,
	MSC3575_STATE_KEY_ME,
	MSC3575_WILDCARD,
	SlidingSync,
	SlidingSyncEvent,
	SlidingSyncState,
} from 'matrix-js-sdk/lib/sliding-sync';
export type { MSC3575List, MSC3575RoomData, MSC3575RoomSubscription, MSC3575SlidingSyncResponse } from 'matrix-js-sdk/lib/sliding-sync';
export type { RoomMessageEventContent, StateEvents, TimelineEvents } from 'matrix-js-sdk/lib/types';
export { sleep } from 'matrix-js-sdk/lib/utils';

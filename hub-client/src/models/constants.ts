/**
 * Commonly used constants and defaults in the application
 */

const SystemDefaults = {
	syncIntervalMS: 30_000, // Long-poll timeout handed to SlidingSync, not a polling interval: the server holds the request open until it has something to send, up to this long. Events still arrive immediately; a short value only forces needless reconnects, which on mobile keep the radio awake and compete with the initial load.
	SubscriptionRoomTimelineLimit: 50, // Find the right balance: filtering of events needs to be done clientside, but we need the first message. In the mean time initial read should be fast.
	initialRoomTimelineLimit: 30, // Initially load less messages in the rooms: makes startup faster, but filtering on messages is client-side, so we need at least one message
	roomTimelineLimit: 100, // Max messages in the sliding window
	paginationBatchSize: 100, // Messages to fetch per pagination
	initialRoomListRange: 99999, // Initial number of rooms to fetch, in the future perhaps paginate this?
	publicRoomsReload: 86_400_000, // Time to cache public rooms. Reload will be forced after creating.editing new rooms, so this can be long. Now set to one day.
	mainRoomListRange: 40, // Number of rooms to fetch during main sync, lowering this leads to rooms possibly not directly loaded. Higher values give longer initial loadingtimes.
	longPressDuration: 250, // Amount of milliseconds for a long-press
	messageGroupGap: 60 * 60 * 1000, // Amount of miliseconds for the message group threshold
	maxLibraryFiles: 100, // Maximum amount of files to store in the file library
	maxLibraryPages: 5, // Maximum pages of library events to fetch when opening the file library
	maxPublicRoomsPages: 100, // Safety cap on publicRooms pagination (100 rooms per page → 10.000 rooms) so a misbehaving next_batch can never loop forever
	maxPaginationIterations: 5, // Maximum retries to get the retreived visible messages to match the paginationBatchSize
} as const;

// options for sliding sync
enum SlidingSyncOptions {
	byRecency = 'by_recency', // sort on most recently received event
	byNotificationLevel = 'by_notification_level', // sort on highlight_count + notification_count
	byName = 'by_name', // sort on name, forces server to use the roomcalculation
	roomList = 'roomList',
	initialRoomList = 'initalRoomList',
	mainRoomList = 'mainRoomList',
	unreadOnlyInitialRoomList = 'unreadOnlyInitalRoomList',
	unreadOnlyMainRoomList = 'unreadOnlyMainRoomList',
}

// common matrix types
enum MatrixType {
	StateKey = 'state_key',
	MemberShip = 'membership',
	IsDirect = 'is_direct',
	Join = 'join',
	Invite = 'invite',
}

// Eventtypes that are not covered by Matrix Constants
enum MatrixEventType {
	RoomName = 'm.room.name',
	RoomType = 'm.room.type',
	RoomAvatar = 'm.room.avatar',
	RoomMember = 'm.room.member',
	RoomMessage = 'm.room.message',
	RoomRedaction = 'm.room.redaction',
	RoomReceipt = 'm.room.receipt',
	RoomReadMarker = 'm.room.read_markers',
	YellowCard = 'pubhubs.yellow_card',
	YellowCardAccepted = 'pubhubs.yellow_card_accepted', // Room account data, see TYellowCardAcceptedContent
	Timeout = 'pubhubs.timeout',
}

// Relation strings that are not included in Matrix enums (yet)
enum RelationType {
	// TODO replace other occurences of these strings with this enum
	RelType = 'rel_type',
	RelatesTo = 'm.relates_to',
	InReplyTo = 'm.in_reply_to',
	Thread = 'm.thread',
	Replace = 'm.replace',
	Reference = 'm.reference',
	Annotation = 'm.annotation',
	EventId = 'event_id',
	Hide = 'hide',
	UnHide = 'unhide',
	ExpertVerify = 'pubhubs.expert_verify',
	ExpertUnverify = 'pubhubs.expert_unverify',
}

// Redaction strings that are not included in Matrix enums
enum Redaction {
	Reason = 'reason',
	Redacts = 'redacts',
	Deleted = 'Deleted',
	DeletedFromThread = 'Deleted from thread',
	DeletedFromLibrary = 'Deleted from library',
}

// Emits must be of type string so double ""
enum RoomEmit {
	ScrollToEventId = 'scrollToEventId',
	ScrolledToEventId = 'scrolledToEventId',
}

enum ScrollPosition {
	Start = 'start',
	Center = 'center',
	End = 'end',
	TopWithPadding = 'topWithPadding',
}

enum ScrollSelect {
	Select = 'select',
	Highlight = 'highlight',
}

enum ScrollBehavior {
	Smooth = 'smooth',
	Auto = 'auto',
}

/**
 * Timeline scroll constants
 *
 * Used by useTimelineScroll, useReadMarker, and useTimelinePagination composables.
 */
const TimelineScrollConstants = {
	SCROLL_THRESHOLD: 50, // Pixels from scrollTop=0 to be considered "at newest"
	SCROLL_DEBOUNCE: 100, // Milliseconds to debounce scroll events
	SCROLL_DURATION: 300, // Milliseconds for smooth scroll animation duration
	READ_DELAY_MS: 1000, // Milliseconds message must be visible to mark as read
	PAGINATION_COOLDOWN: 100, // Milliseconds before re-enabling pagination observer after load
	TOP_PADDING: 80, // Padding from visual top when using TopWithPadding scroll position
} as const;

enum OnboardingType {
	consent = 'consent',
	full = 'full',
}

enum notice {
	NoticesUser = 'notices_user',
}

enum QueryParameterKey {
	EventId = 'eventid',
}
// File types
const imageTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/svg'];
const imageTypesExt = ['png', 'jpeg', 'jpg', 'gif', 'svg'];
const mediaTypes = ['audio/wave', 'audio/wav', 'audio/x-wav', 'audio/x-pn-wav', 'audio/webm', 'video/webm', 'audio/ogg', 'video/ogg', 'application/ogg'];
const fileTypes = [
	'application/pdf',
	'application/txt',
	'text/plain',
	'application/vnd.oasis.opendocument.presentation',
	'application/vnd.oasis.opendocument.text',
	'application/vnd.ms-powerpoint',
	'application/vnd.openxmlformats-officedocument.presentationml.presentation',
	'application/rtf',
	'application/vnd.ms-excel',
	'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
	'application/zip',
	'text/calendar',
	'application/msword',
	'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
	'text/csv',
];

const allTypes = [...imageTypes, ...mediaTypes, ...fileTypes];

/**
 * Least time between two notifications for ordinary messages of one hub, so a busy room does not
 * keep buzzing. Mentions and private messages always notify.
 */
const MESSAGE_NOTIFICATION_INTERVAL_MS = 60_000;

// interfaces
interface RelatedEventsOptions {
	eventType?: string;
	contentRelType?: string;
}

export {
	SystemDefaults,
	SlidingSyncOptions,
	MatrixEventType,
	MatrixType,
	RelationType,
	Redaction,
	RoomEmit,
	ScrollPosition,
	ScrollSelect,
	ScrollBehavior,
	TimelineScrollConstants,
	OnboardingType,
	imageTypes,
	mediaTypes,
	fileTypes,
	allTypes,
	imageTypesExt,
	RelatedEventsOptions,
	QueryParameterKey,
	notice,
	MESSAGE_NOTIFICATION_INTERVAL_MS,
};

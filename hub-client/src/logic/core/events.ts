// Packages
import { EventTimeLineHandler } from '@hub-client/logic/core/eventTimeLineHandler';

import { MatrixEventType } from '@hub-client/models/constants';
// Models
import { type TEvent } from '@hub-client/models/events/TEvent';
import { EventType, type MatrixEvent, MsgType } from '@hub-client/models/matrix/TMatrix';

// Stores
import { useRooms } from '@hub-client/stores/rooms';

enum PubHubsStateEventType {
	Timeout = 'pubhubs.timeout',
	YellowCard = 'pubhubs.yellow_card',
}

enum VideocallStateType {
	Started = 'started',
	Joined = 'joined',
	Left = 'left',
	Ended = 'ended',
	StartedEnded = 'started and ended', // For direct rooms where the messages are not in a thread
}

enum PubHubsMsgType {
	Default = '',
	SignedMessage = 'pubhubs.signed_message',
	AskDisclosureMessage = 'pubhubs.ask_disclosure_message',
	DisclosedMessage = 'pubhubs.disclosed_message',
	AnnouncementMessage = 'pubhubs.announcement_message',
	WhisperMessage = 'pubhubs.whisper_message',
	VotingWidget = 'pubhubs.voting_widget.widget',
	VotingWidgetEdit = 'pubhubs.voting_widget.edit',
	VotingWidgetVote = 'pubhubs.voting_widget.vote',
	VotingWidgetClose = 'pubhubs.voting_widget.close',
	VotingWidgetOpen = 'pubhubs.voting_widget.open',
	VotingWidgetPickOption = 'pubhubs.voting_widget.pick_option',
	VotingWidgetAddVoteOption = 'pubhubs.voting_widget.add_vote_option',
	VotingWidgetReply = 'pubhubs.voting_widget.reply',
	VotingWidgetModify = 'pubhubs.voting_widget.modify',
	VideoCall = 'pubhubs.videocall',
	VideoCallModify = 'pubhubs.videocall.modify',
	SignedFileMessage = 'pubhubs.roomlibrary.signed_file',
	LibraryFileMessage = 'pubhubs.roomlibrary.file',
	ForumTopic = MatrixEventType.RoomMessage, // 'm.room.message',
	HideMessage = 'pubhubs.hide_message',
	ExpertVerification = 'pubhubs.expert_verification',
}

enum PubHubsInvisibleMsgType {
	VotingWidgetEdit = 'pubhubs.voting_widget.edit',
	VotingWidgetVote = 'pubhubs.voting_widget.vote',
	VotingWidgetClose = 'pubhubs.voting_widget.close',
	VotingWidgetOpen = 'pubhubs.voting_widget.open',
	VotingWidgetPickOption = 'pubhubs.voting_widget.pick_option',
	VotingWidgetAddVoteOption = 'pubhubs.voting_widget.add_vote_option',
	VotingWidgetReply = 'pubhubs.voting_widget.reply',
	VotingWidgetModify = 'pubhubs.voting_widget.modify',
}

class Events {
	//private readonly client: MatrixClient;
	private readonly eventTimeLineHandler = new EventTimeLineHandler();

	/**
	 * Matrix Events
	 */

	eventRoomTimeline(event: MatrixEvent, _toStartOfTimeline: boolean | undefined) {
		// Process messages with a user authored body through the timeline handler, so they all get the
		// same treatment: escaping of plain text, newlines to <br/>, URLs to clickable links.
		// Announcements and whispers are included: their body is typed in the same message input, so
		// leaving them out meant their text was rendered raw (and truncated at the first `<`).
		const msgtype = event.event.content?.msgtype;
		if (
			event.event.type === EventType.RoomMessage &&
			(msgtype === MsgType.Text ||
				msgtype === MsgType.File ||
				msgtype === MsgType.Image ||
				msgtype === MsgType.Emote ||
				msgtype === PubHubsMsgType.AnnouncementMessage ||
				msgtype === PubHubsMsgType.WhisperMessage)
		) {
			event.event = this.eventTimeLineHandler.transformEventContent(event.event as Partial<TEvent>);
		}

		if (event.event.type === EventType.RoomMessage && event.event.content?.msgtype === MsgType.Notice) {
			const rooms = useRooms();
			//Messages are only in rooms.
			const roomId = event.getRoomId();
			if (roomId) {
				rooms.addProfileNotice(roomId, event.getContent().body);
			}
		}
	}
}

export { Events, PubHubsMsgType as PubHubsMgType, PubHubsInvisibleMsgType, PubHubsStateEventType, VideocallStateType };

// Models
import {
	type IEvent,
	type RoomCanonicalAliasEventContent,
	type RoomCreateEventContent,
	type RoomHistoryVisibilityEventContent,
	type RoomJoinRulesEventContent,
	type RoomMemberEventContent,
	type RoomNameEventContent,
	type RoomPowerLevelsEventContent,
	type RoomTopicEventContent,
} from '@hub-client/models/matrix/TMatrix';

export interface TStateEvent<C extends object = Record<string, unknown>> extends Omit<IEvent, 'content'> {
	content: C;
	type:
		| 'm.room.create'
		| 'm.room.history_visibility'
		| 'm.room.join_rules'
		| 'm.room.member'
		| 'm.room.name'
		| 'm.room.power_levels'
		| 'm.room.topic'
		| 'm.room.canonical_alias';
	age: number;
	user_id: string;
}
export interface TRoomCreate extends TStateEvent<RoomCreateEventContent> {
	type: 'm.room.create';
}

interface TRoomVisibleHistory extends TStateEvent<RoomHistoryVisibilityEventContent> {
	type: 'm.room.history_visibility';
}

interface TRoomJoinRules extends TStateEvent<RoomJoinRulesEventContent> {
	type: 'm.room.join_rules';
}

interface TRoomMemberEvent extends TStateEvent<RoomMemberEventContent> {
	type: 'm.room.member';
}

interface TRoomName extends TStateEvent<RoomNameEventContent> {
	type: 'm.room.name';
}

interface TRoomPowerLevels extends TStateEvent<RoomPowerLevelsEventContent> {
	type: 'm.room.power_levels';
}

interface TRoomTopic extends TStateEvent<RoomTopicEventContent> {
	type: 'm.room.topic';
}

interface TRoomCanonicalAlias extends TStateEvent<RoomCanonicalAliasEventContent> {
	type: 'm.room.canonical_alias';
}

// State Response that can by used in admin room state api.
export interface TState {
	state: (TRoomCreate | TRoomVisibleHistory | TRoomJoinRules | TRoomMemberEvent | TRoomName | TRoomPowerLevels | TRoomTopic | TRoomCanonicalAlias)[];
}

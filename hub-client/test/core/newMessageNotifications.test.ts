// Packages
import { EventType, type MatrixClient, MatrixEvent, type Room as MatrixRoom, MsgType } from 'matrix-js-sdk';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

// Models
import { RelationType } from '@hub-client/models/constants';
import { RoomType } from '@hub-client/models/rooms/TBaseRoom';

// Services
import { MatrixService } from '@hub-client/services/matrix.service';

// Stores
import { MessageType, useMessageBox } from '@hub-client/stores/messagebox';

const ME = '@me:test';
const OTHER = '@other:test';
const START = 1_000_000;

type Handler = (event: MatrixEvent, room: MatrixRoom | undefined, toStartOfTimeline: boolean | undefined) => void;

const makeEvent = (overrides: { sender?: string; ts?: number; content?: Record<string, unknown> } = {}) =>
	new MatrixEvent({
		type: EventType.RoomMessage,
		event_id: `$${Math.random()}`,
		sender: overrides.sender ?? OTHER,
		origin_server_ts: overrides.ts ?? START + 1,
		content: overrides.content ?? { msgtype: MsgType.Text, body: 'hello' },
	});

const makeRoom = (type: string = RoomType.PH_MESSAGES_DEFAULT) => ({ roomId: '!room:test', name: 'General', getType: () => type }) as unknown as MatrixRoom;

describe('MatrixService new-message notifications', () => {
	let handler: Handler;
	let sendMessage: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		setActivePinia(createPinia());
		vi.useFakeTimers();
		vi.setSystemTime(START);
		const client = { getUserId: () => ME } as unknown as MatrixClient;
		const service = new MatrixService(client);
		// Set up as startSync would, without running a sync.
		const internals = service as unknown as { syncStartedAt: number; notifyNewMessage: Handler };
		internals.syncStartedAt = START;
		handler = internals.notifyNewMessage;
		sendMessage = vi.spyOn(useMessageBox(), 'sendMessage').mockImplementation(() => {});
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	const sentContents = () => sendMessage.mock.calls.map(([message]) => (message as { type: MessageType; content: unknown }).content);

	test('notifies a new message from someone else, with the room name', () => {
		handler(makeEvent(), makeRoom(), false);
		expect(sendMessage).toHaveBeenCalledTimes(1);
		expect(sendMessage.mock.calls[0][0]).toMatchObject({
			type: MessageType.UnreadMessages,
			content: { kind: 'message', roomId: '!room:test', roomName: 'General' },
		});
	});

	test('ignores events from before the sync started, scrollback and own messages', () => {
		handler(makeEvent({ ts: START - 1 }), makeRoom(), false);
		handler(makeEvent(), makeRoom(), true);
		handler(makeEvent({ sender: ME }), makeRoom(), false);
		expect(sendMessage).not.toHaveBeenCalled();
	});

	test('ignores events that are not shown, and forum rooms', () => {
		handler(makeEvent({ content: { msgtype: MsgType.Notice, body: 'bot' } }), makeRoom(), false);
		handler(makeEvent(), makeRoom(RoomType.PH_FORUM_ROOM), false);
		expect(sendMessage).not.toHaveBeenCalled();
	});

	test('throttles ordinary messages per hub', () => {
		handler(makeEvent(), makeRoom(), false);
		handler(makeEvent(), makeRoom(), false);
		expect(sendMessage).toHaveBeenCalledTimes(1);

		vi.advanceTimersByTime(60_000);
		handler(makeEvent({ ts: Date.now() }), makeRoom(), false);
		expect(sendMessage).toHaveBeenCalledTimes(2);
	});

	test('always notifies mentions and private messages, without a private room name', () => {
		const mention = { msgtype: MsgType.Text, body: 'hi', 'm.mentions': { room: false, user_ids: [ME] } };
		handler(makeEvent(), makeRoom(), false);
		handler(makeEvent({ content: mention }), makeRoom(), false);
		handler(makeEvent(), makeRoom(RoomType.PH_MESSAGES_DM), false);
		handler(makeEvent({ content: mention }), makeRoom(RoomType.PH_MESSAGES_DM), false);
		expect(sentContents()).toEqual([
			{ kind: 'message', roomId: '!room:test', roomName: 'General' },
			{ kind: 'mention', roomId: '!room:test', roomName: 'General' },
			{ kind: 'private', roomId: '!room:test' },
			{ kind: 'private', roomId: '!room:test' },
		]);
	});

	test('notifies a mention in a thread reply, but not an edit repeating a mention', () => {
		const mentions = { room: false, user_ids: [ME] };
		const threadReply = {
			msgtype: MsgType.Text,
			body: 'hi',
			'm.mentions': mentions,
			[RelationType.RelatesTo]: { rel_type: RelationType.Thread, event_id: '$root' },
		};
		const edit = {
			msgtype: MsgType.Text,
			body: '* hi',
			'm.mentions': mentions,
			[RelationType.RelatesTo]: { rel_type: RelationType.Replace, event_id: '$orig' },
		};
		handler(makeEvent({ content: edit }), makeRoom(), false);
		expect(sendMessage).not.toHaveBeenCalled();
		handler(makeEvent({ content: threadReply }), makeRoom(), false);
		expect(sentContents()).toEqual([{ kind: 'mention', roomId: '!room:test', roomName: 'General' }]);
	});
});

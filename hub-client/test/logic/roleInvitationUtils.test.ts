import { type IRoomEvent } from 'matrix-js-sdk';
import { describe, expect, test } from 'vitest';

import { PubHubsMgType } from '@hub-client/logic/core/events';
import { RoleInvitationStatus, parseRoleInvitations } from '@hub-client/logic/utils/roleInvitationUtils';

import { DisclosurePurpose } from '@hub-client/models/components/signedMessages';

const DM = '!dm:hub';
const USER = '@member:hub';

const request = (eventId: string, roomId: string, ts: number, purpose?: DisclosurePurpose) =>
	({
		event_id: eventId,
		origin_server_ts: ts,
		sender: '@steward:hub',
		content: { msgtype: PubHubsMgType.AskDisclosureMessage, ask_disclosure_message: { userId: USER, replyToRoomId: roomId, purpose } },
	}) as unknown as IRoomEvent;

const disclosure = (eventId: string, ts: number) =>
	({
		event_id: eventId,
		origin_server_ts: ts,
		sender: USER,
		content: { msgtype: PubHubsMgType.DisclosedMessage, signed_message: { disclosed: [[{ id: 'pbdf.email', rawvalue: 'a@b.nl' }]] } },
	}) as unknown as IRoomEvent;

const parse = (events: IRoomEvent[], isInvitationRoom = () => true) => parseRoleInvitations(events, DM, isInvitationRoom, (id) => `name of ${id}`);

describe('parseRoleInvitations', () => {
	test('a request without a disclosure is pending', () => {
		const [invitation] = parse([request('$req', '!room:hub', 1)]);
		expect(invitation).toMatchObject({ status: RoleInvitationStatus.Pending, attributes: null, purpose: DisclosurePurpose.Steward, disclosureRoomId: DM });
	});

	test('a disclosure by the invited user makes it disclosed, with its attributes', () => {
		const [invitation] = parse([request('$req', '!room:hub', 1, DisclosurePurpose.Expert), disclosure('$dis', 2)]);
		expect(invitation).toMatchObject({
			status: RoleInvitationStatus.Disclosed,
			disclosedEventId: '$dis',
			purpose: DisclosurePurpose.Expert,
			attributes: [{ id: 'pbdf.email', rawvalue: 'a@b.nl' }],
			displayName: `name of ${USER}`,
		});
	});

	test('keeps only the latest request per room, in any event order', () => {
		const invitations = parse([request('$new', '!room:hub', 5), request('$old', '!room:hub', 1), request('$other', '!other:hub', 3)]);
		expect(invitations.map((i) => i.requestEventId).sort()).toEqual(['$new', '$other']);
	});

	test('skips rooms that are not listed', () => {
		expect(parse([request('$req', '!room:hub', 1)], () => false)).toEqual([]);
	});
});

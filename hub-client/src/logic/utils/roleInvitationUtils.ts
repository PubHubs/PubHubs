// Logic
import { PubHubsMgType } from '@hub-client/logic/core/events';
import { createLogger } from '@hub-client/logic/logging/Logger';

// Models
import { DisclosurePurpose } from '@hub-client/models/components/signedMessages';
import { type IRoomEvent } from '@hub-client/models/matrix/TMatrix';
import { UserPowerLevel } from '@hub-client/models/users/TUser';

// Services
import { useMatrixService } from '@hub-client/services/matrix.service';

// Types
enum RoleInvitationStatus {
	Disclosed = 'disclosed',
	Pending = 'pending',
}

type TRoleInvitation = {
	userId: string;
	displayName: string;
	status: RoleInvitationStatus.Disclosed | RoleInvitationStatus.Pending;
	attributes: Array<{ id: string; rawvalue: string }> | null;
	roomId: string;
	disclosureRoomId: string;
	disclosedEventId?: string;
	requestEventId: string;
	purpose: DisclosurePurpose;
};

const logger = createLogger('role-invitations');

/**
 * Builds the role invitations from one DM room's messages: the latest disclosure request per target room, paired with the
 * invited user's disclosure.
 * @param events - The DM room's messages, in any order
 * @param isInvitationRoom - Whether invitations to this target room should be listed
 * @param displayName - Resolves a user's display name
 */
const parseRoleInvitations = (
	events: IRoomEvent[],
	disclosureRoomId: string,
	isInvitationRoom: (roomId: string) => boolean,
	displayName: (userId: string) => string,
): TRoleInvitation[] => {
	const sortedEvents = [...events].sort((a, b) => (b.origin_server_ts ?? 0) - (a.origin_server_ts ?? 0));

	// Newest first, so the first request found for a room is its latest
	const requestsByRoom = new Map<string, IRoomEvent>();
	for (const event of sortedEvents) {
		if (event.content.msgtype !== PubHubsMgType.AskDisclosureMessage) continue;
		const targetRoomId = event.content.ask_disclosure_message?.replyToRoomId;
		if (targetRoomId && isInvitationRoom(targetRoomId) && !requestsByRoom.has(targetRoomId)) {
			requestsByRoom.set(targetRoomId, event);
		}
	}

	const invitations: TRoleInvitation[] = [];
	for (const [targetRoomId, latestRequest] of requestsByRoom) {
		const userId = latestRequest.content.ask_disclosure_message.userId;
		const purpose = latestRequest.content.ask_disclosure_message.purpose ?? DisclosurePurpose.Steward;
		const userDisclosedMessage = sortedEvents.find((e) => e.content.msgtype === PubHubsMgType.DisclosedMessage && e.sender === userId);
		const attributes =
			userDisclosedMessage?.content.signed_message.disclosed.flat().map((a: { id: string; rawvalue: string }) => ({ id: a.id, rawvalue: a.rawvalue })) ??
			null;

		invitations.push({
			userId,
			displayName: displayName(userId),
			status: userDisclosedMessage ? RoleInvitationStatus.Disclosed : RoleInvitationStatus.Pending,
			attributes,
			roomId: targetRoomId,
			disclosureRoomId,
			disclosedEventId: userDisclosedMessage?.event_id,
			requestEventId: latestRequest.event_id,
			purpose,
		});
	}
	return invitations;
};

/**
 * The power level a user gets when their invitation is accepted.
 */
const roleInvitationPowerLevel = (invitation: TRoleInvitation): number =>
	invitation.purpose === DisclosurePurpose.Expert ? UserPowerLevel.Expert : UserPowerLevel.Steward;

/**
 * Removes the request and the disclosure from the DM, which is what closes an invitation. Failures are only logged: a
 * leftover message just lists the invitation again.
 */
const redactRoleInvitation = async (invitation: TRoleInvitation): Promise<void> => {
	try {
		await useMatrixService().redactEvent(invitation.disclosureRoomId, invitation.requestEventId);
	} catch (error) {
		logger.error('Failed to redact disclosure request event:', error);
	}

	if (invitation.disclosedEventId) {
		try {
			await useMatrixService().redactEvent(invitation.disclosureRoomId, invitation.disclosedEventId);
		} catch (error) {
			logger.error('Failed to redact disclosed event:', error);
		}
	}
};

export { parseRoleInvitations, redactRoleInvitation, RoleInvitationStatus, roleInvitationPowerLevel, TRoleInvitation };

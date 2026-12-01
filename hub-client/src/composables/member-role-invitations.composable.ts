// Packages
import { Direction, EventType, Filter } from 'matrix-js-sdk';
import { type MaybeRefOrGetter, computed, ref, toValue, watch } from 'vue';

// Composables
import { useRoles } from '@hub-client/composables/roles.composable';

// Logic
import { createLogger } from '@hub-client/logic/logging/Logger';
import {
	RoleInvitationStatus,
	type TRoleInvitation,
	parseRoleInvitations,
	redactRoleInvitation,
	roleInvitationPowerLevel,
} from '@hub-client/logic/utils/roleInvitationUtils';

// Models
import { DisclosurePurpose } from '@hub-client/models/components/signedMessages';
import { RoomType } from '@hub-client/models/rooms/TBaseRoom';
import { UserPowerLevel } from '@hub-client/models/users/TUser';

// Stores
import { usePubhubsStore } from '@hub-client/stores/pubhubs';
import { useRooms } from '@hub-client/stores/rooms';
import { useUser } from '@hub-client/stores/user';

/**
 * The role invitations of one member, disclosed or still pending. Only the current user's own DMs with the member are
 * searched, since that is where their requests live.
 * @param userId - The member whose invitations are listed
 */
function useMemberRoleInvitations(userId: MaybeRefOrGetter<string>) {
	const pubhubsStore = usePubhubsStore();
	const roomStore = useRooms();
	const userStore = useUser();
	const roles = useRoles();
	const logger = createLogger('member-role-invitations');

	// The same page size the manage-roles page reads per DM
	const MESSAGES_PER_PAGE = 50;
	// Lets a slower, earlier load be told apart from the latest one
	let loadVersion = 0;

	const invitations = ref<TRoleInvitation[]>([]);
	// The invitation an accept or decline is in progress for, so its buttons can show that
	const busyInvitation = ref<TRoleInvitation>();
	const failedInvitation = ref<TRoleInvitation>();

	// Accepting changes a power level, which the hub only allows stewards and up to do. Declining only touches the DM.
	const canAccept = (invitation: TRoleInvitation) =>
		invitation.status === RoleInvitationStatus.Disclosed && roles.userPowerLevel(invitation.roomId) >= UserPowerLevel.Steward;

	// DM rooms the member is in, read from the room list since their members aren't necessarily loaded
	const dmRoomIds = computed(() =>
		roomStore.roomList
			.filter((entry) => entry.roomType === RoomType.PH_MESSAGES_DM)
			.filter((entry) => entry.stateEvents.some((e) => e.type === EventType.RoomMember && e.state_key === toValue(userId)))
			.map((entry) => entry.roomId),
	);

	// Watched as a string: the room list hands out a new array on every sync, which must not refetch each time
	watch(
		[() => toValue(userId), () => dmRoomIds.value.join(',')],
		([memberId], previous) => {
			// Only another member empties the list, a reload for the same one keeps showing it meanwhile
			if (memberId !== previous?.[0]) invitations.value = [];
			load();
		},
		{ immediate: true },
	);

	async function load() {
		const version = ++loadVersion;
		const memberId = toValue(userId);
		failedInvitation.value = undefined;
		if (!memberId || memberId === userStore.userId) {
			invitations.value = [];
			return;
		}

		const eventFilter = new Filter(undefined);
		eventFilter.setDefinition({ room: { timeline: { limit: MESSAGES_PER_PAGE, types: [EventType.RoomMessage] } } });

		const found = await Promise.all(
			dmRoomIds.value.map(async (roomId) => {
				try {
					const events = await pubhubsStore.client.createMessagesRequest(roomId, null, MESSAGES_PER_PAGE, Direction.Backward, eventFilter);
					return parseRoleInvitations(
						events?.chunk ?? [],
						roomId,
						() => true,
						(id) => userStore.userDisplayName(id) ?? id,
					);
				} catch (error) {
					logger.error(`Failed to fetch messages from DM room ${roomId}:`, error);
					return [];
				}
			}),
		);
		// A slower answer for an earlier load, possibly of another member, must not overwrite this one
		if (version !== loadVersion) return;
		// Information requests only ask for attributes, they don't offer a role
		invitations.value = found
			.flat()
			.filter((inv) => inv.userId === memberId && inv.purpose !== DisclosurePurpose.Information)
			// Disclosed first: those are the ones waiting on the current user
			.sort((a, b) => Number(b.status === RoleInvitationStatus.Disclosed) - Number(a.status === RoleInvitationStatus.Disclosed));
	}

	const removeInvitation = (invitation: TRoleInvitation) => {
		invitations.value = invitations.value.filter((inv) => inv !== invitation);
	};

	/**
	 * Gives the member the invited role and closes the invitation.
	 * @returns whether the power level change went through
	 */
	const accept = async (invitation: TRoleInvitation): Promise<boolean> => {
		busyInvitation.value = invitation;
		failedInvitation.value = undefined;
		try {
			await pubhubsStore.client.setPowerLevel(invitation.roomId, invitation.userId, roleInvitationPowerLevel(invitation));
			await redactRoleInvitation(pubhubsStore.client, invitation);
			removeInvitation(invitation);
			return true;
		} catch (error) {
			logger.error('Failed to accept role invitation:', error);
			failedInvitation.value = invitation;
			return false;
		} finally {
			busyInvitation.value = undefined;
		}
	};

	const decline = async (invitation: TRoleInvitation): Promise<void> => {
		busyInvitation.value = invitation;
		failedInvitation.value = undefined;
		await redactRoleInvitation(pubhubsStore.client, invitation);
		removeInvitation(invitation);
		busyInvitation.value = undefined;
	};

	return {
		invitations,
		busyInvitation,
		failedInvitation,
		canAccept,
		accept,
		load,
		decline,
	};
}

export { useMemberRoleInvitations };

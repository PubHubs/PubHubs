// Packages
import { type Ref, capitalize, computed } from 'vue';
import { useI18n } from 'vue-i18n';

// Composables
import { useModerationBase } from '@hub-client/composables/moderation/base.composable';
import { useModerationKick } from '@hub-client/composables/moderation/kick.composable';
import { useModerationRedCard } from '@hub-client/composables/moderation/red-card.composable';
import { useModerationTimeout } from '@hub-client/composables/moderation/timeout.composable';
import { useModerationWhisper } from '@hub-client/composables/moderation/whisper.composable';
import { useModerationYellowCard } from '@hub-client/composables/moderation/yellow-card.composable';
import { useRoles } from '@hub-client/composables/roles.composable';

// Models
import { ContextVariant, type MenuItem } from '@hub-client/models/components/contextMenu.models';
import { UserAction, UserPowerLevel } from '@hub-client/models/users/TUser';

// Stores
import { type Room } from '@hub-client/stores/rooms';
import { FeatureFlag, useSettings } from '@hub-client/stores/settings';
import { useUser } from '@hub-client/stores/user';

/**
 * The steward actions on a member of one room, shared by the room's member list and the user management page, which
 * offers them for each room the user is in.
 * @param room - The room the actions apply to; only rooms the current user has joined carry the state they need
 */
function useMemberModeration(room: Ref<Room | undefined>) {
	const { t } = useI18n();
	const user = useUser();
	const settings = useSettings();
	const roles = useRoles();

	const base = useModerationBase(room);
	const yellowCard = useModerationYellowCard(base);
	const redCard = useModerationRedCard(base);
	const kick = useModerationKick();
	const timeout = useModerationTimeout(base);
	const { startWhisperToMember } = useModerationWhisper();

	const roomId = computed(() => room.value?.roomId ?? '');

	const canWhisper = computed(
		() => !!roomId.value && roles.userPowerLevel(roomId.value) >= UserPowerLevel.Steward && settings.isFeatureEnabled(FeatureFlag.whisper),
	);

	const can = (action: UserAction) => !!roomId.value && roles.userHasPermissionForAction(action, roomId.value);

	const whisperItem = (memberId: string): MenuItem => ({
		label: t('menu.whisper'),
		icon: 'whisper',
		onClick: () => startWhisperToMember(memberId),
		variant: ContextVariant.steward,
	});

	const timeOutItem = (memberId: string): MenuItem => ({
		label: capitalize(t('moderation.issue_timeout')),
		icon: 'clock',
		onClick: () => timeout.openTimeoutDialog(roomId.value, memberId),
		variant: ContextVariant.steward,
		title: capitalize(t('moderation.issue_timeout_info', { name: user.userDisplayName(memberId) ?? memberId })),
	});

	const revokeTimeoutItem = (memberId: string): MenuItem => ({
		label: capitalize(t('moderation.revoke_timeout')),
		icon: 'clock-counter-clockwise',
		onClick: () => timeout.revokeTimeout(roomId.value, memberId),
		variant: ContextVariant.steward,
	});

	const revokeRedCardItem = (memberId: string): MenuItem => ({
		label: capitalize(t('moderation.revoke_red_card')),
		icon: 'arrows-counter-clockwise',
		onClick: () => redCard.revokeRedCard(roomId.value, memberId),
		variant: ContextVariant.steward,
	});

	const yellowCardItem = (memberId: string): MenuItem => ({
		label: capitalize(t('moderation.issue_yellow_card')),
		icon: 'exclamation-mark',
		onClick: () => yellowCard.openYellowCardDialog(roomId.value, memberId),
		variant: ContextVariant.yellow,
		title: capitalize(t('moderation.issue_yellow_card_info')),
	});

	const redCardItem = (memberId: string): MenuItem => ({
		label: capitalize(t('moderation.issue_red_card')),
		icon: 'exclamation-mark',
		onClick: () => redCard.openRedCardDialog(roomId.value, memberId),
		variant: ContextVariant.delicate,
		title: capitalize(t('moderation.issue_red_card_info')),
	});

	const revokeYellowCardItem = (memberId: string): MenuItem => ({
		label: capitalize(t('moderation.revoke_yellow_card')),
		icon: 'arrows-counter-clockwise',
		onClick: () => yellowCard.revokeYellowCard(roomId.value, memberId),
		variant: ContextVariant.steward,
	});

	const kickItem = (memberId: string): MenuItem => ({
		label: capitalize(t('moderation.remove_from_room')),
		icon: 'boot',
		onClick: () => kick.openKickDialog(roomId.value, memberId),
		variant: ContextVariant.steward,
	});

	/**
	 * The moderation actions the member profile offers, picked by the member's state in the room.
	 * @param options.whisper - Off outside the room, since a whisper is written in the room itself
	 */
	const moderationItems = (memberId: string, { whisper = true } = {}): MenuItem[] => {
		const offerWhisper = whisper && canWhisper.value;
		if (memberId === user.userId) return [];
		if (redCard.isUserBanned(memberId)) return can(UserAction.Ban) ? [revokeRedCardItem(memberId)] : [];

		// Moderation only applies to plain members; stewards and experts can only be whispered to
		if (!base.nonPowerMemberIds.value.includes(memberId)) {
			return offerWhisper && base.allMembers.value.includes(memberId) ? [whisperItem(memberId)] : [];
		}

		const canKick = can(UserAction.Kick);
		return [
			...(offerWhisper ? [whisperItem(memberId)] : []),
			...(canKick ? [kickItem(memberId)] : []),
			...(can(UserAction.Timeout) && timeout.canTimeoutUser(memberId)
				? [timeout.isUserTimedOut(memberId) ? revokeTimeoutItem(memberId) : timeOutItem(memberId)]
				: []),
			...(canKick ? [yellowCardItem(memberId)] : []),
			...(can(UserAction.Ban) ? [redCardItem(memberId)] : []),
			...(canKick && yellowCard.isUserWarned(memberId) ? [revokeYellowCardItem(memberId)] : []),
		];
	};

	return {
		base,
		yellowCard,
		redCard,
		kick,
		timeout,
		canWhisper,
		whisperItem,
		revokeRedCardItem,
		moderationItems,
	};
}

/**
 * Whether useMemberModeration's moderationItems offers anything besides whispering, without setting up the composable
 * for the room: the user management page filters its rooms on this, also those not on screen. Keep the two in step.
 * @param ownPowerLevel - The current user's power level in the room
 */
function hasModerationActions(room: Room | undefined, memberId: string, currentUserId: string | null | undefined, ownPowerLevel: number): boolean {
	// Kick, ban and timeout all come with the steward role
	if (!room || memberId === currentUserId || ownPowerLevel < UserPowerLevel.Steward) return false;
	const membership = room.getMember(memberId)?.membership;
	if (membership === 'ban') return true;
	return membership === 'join' && room.getPowerLevel(memberId) < UserPowerLevel.Expert;
}

export { hasModerationActions, useMemberModeration };

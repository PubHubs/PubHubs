<template>
	<div class="relative flex flex-1 flex-col overflow-hidden">
		<!-- Back button (fixed header; content below scrolls) -->
		<SidebarBackButton @click="$emit('back')" />

		<!-- Scrollable content -->
		<div
			class="flex flex-1 flex-col gap-300 overflow-y-auto px-200 pt-300"
			:class="canManage ? 'pb-1000' : 'pb-400'"
		>
			<!-- Public profile -->
			<div class="bg-surface-base rounded-base border-surface-elevated flex items-center gap-150 border-3 p-200 transition-colors">
				<Avatar
					:avatar-url="userStore.userAvatar(userId)"
					:user-id="userId"
					:room-id="room.roomId"
					class="h-10 w-10 shrink-0"
				/>
				<div class="gap-050 flex min-w-0 flex-1 flex-col items-start">
					<UserDisplayName
						:user-id="userId"
						:user-display-name="userStore.userDisplayName(userId)"
						:room-id="room.roomId"
					/>
					<RoomBadge
						:room-id="room.roomId"
						:user="userId"
					/>
				</div>
				<Icon
					v-if="warned && !banned"
					type="exclamation-mark"
					class="text-accent-yellow"
				/>
				<Icon
					v-if="banned"
					type="exclamation-mark"
					class="text-accent-red"
				/>
				<div
					v-if="formattedTimeout"
					class="text-accent-red-interactive gap-050 flex items-center"
				>
					<Icon
						type="clock"
						size="sm"
					/>
					<span class="text-label-small">{{ formattedTimeout }}</span>
				</div>
			</div>
			<!-- User description -->
			<CollapsibleHeader
				v-if="userDescription"
				:collapsible="false"
				:label="t('rooms.profile_user_description')"
			>
				<P class="break-words whitespace-pre-line">{{ userDescription }}</P>
			</CollapsibleHeader>

			<!-- Expert profile. Anyone can fill in the profile field, so it is only shown for members who are an expert in this room. -->
			<CollapsibleHeader
				v-if="isExpertInRoom && expertProfile?.credentials"
				:collapsible="false"
				:label="t('expert.expert')"
			>
				<template #right>
					<Icon
						class="text-accent-expert"
						size="sm"
						type="seal-check"
					/>
				</template>
				<dl class="bg-surface-base rounded-base border-surface-elevated flex flex-col gap-150 border-3 p-200">
					<div class="gap-025 flex flex-col">
						<dt class="text-label-tiny text-on-surface-dim uppercase">{{ t('expert.credentials') }}</dt>
						<dd class="text-body-small text-on-surface break-words">{{ expertProfile.credentials }}</dd>
					</div>
					<div
						v-if="expertProfile.institution"
						class="gap-025 flex flex-col"
					>
						<dt class="text-label-tiny text-on-surface-dim uppercase">{{ t('expert.institution') }}</dt>
						<dd class="text-body-small text-on-surface break-words">{{ expertProfile.institution }}</dd>
					</div>
					<div
						v-if="expertProfile.specializations?.length"
						class="gap-050 flex flex-col"
					>
						<dt class="text-label-tiny text-on-surface-dim uppercase">{{ t('expert.specializations_heading') }}</dt>
						<dd class="gap-050 flex flex-wrap">
							<Chip
								v-for="specialization in expertProfile.specializations"
								:key="specialization"
								badge-classes="border-accent-expert text-accent-expert"
								:badge-label="specialization"
							>
								{{ specialization }}
							</Chip>
						</dd>
					</div>
				</dl>
			</CollapsibleHeader>

			<!-- Role invitations for the member, disclosed or still pending, decided on here -->
			<CollapsibleHeader
				v-if="invitations.length"
				:collapsible="false"
				:label="t('roles.filter_invitations')"
			>
				<template #right>
					<Pill :value="invitations.length" />
				</template>
				<div class="flex flex-col gap-150">
					<div
						v-for="invitation in invitations"
						:key="`${invitation.disclosureRoomId}-${invitation.roomId}`"
						class="bg-surface-base rounded-base border-surface-elevated flex flex-col gap-150 border-3 p-200"
					>
						<div class="flex items-center justify-between gap-100">
							<span class="truncate text-sm font-semibold">{{ roomName(invitation.roomId) }}</span>
							<span
								class="py-050 shrink-0 rounded-full px-150 text-xs"
								:class="getStatusClasses(invitation.status)"
							>
								{{ getStatusLabel(invitation.status) }}
							</span>
						</div>
						<span
							class="py-050 w-fit rounded-full px-150 text-xs"
							:class="getTypeClasses(invitationType(invitation))"
						>
							{{ getTypeLabel(invitationType(invitation)) }}
						</span>
						<dl
							v-if="invitation.attributes?.length"
							class="flex flex-col gap-100"
						>
							<div
								v-for="attr in invitation.attributes"
								:key="attr.id"
								class="flex flex-col"
							>
								<dt class="text-on-surface-dim text-xs">{{ attr.id }}</dt>
								<dd class="text-sm break-words">{{ attr.rawvalue }}</dd>
							</div>
						</dl>
						<p
							v-if="failedInvitation === invitation"
							aria-live="assertive"
							class="text-accent-red text-label-small text-pretty"
							role="alert"
						>
							{{ t('admin.user_perm_change_failed') }}
						</p>
						<div class="flex gap-100">
							<Button
								v-if="canAccept(invitation)"
								class="flex-1"
								:disabled="!!busyInvitation"
								:loading="busyInvitation === invitation"
								size="sm"
								@click="onAccept(invitation)"
							>
								{{ t('roles.accept_invitation') }}
							</Button>
							<Button
								class="flex-1"
								:disabled="!!busyInvitation"
								size="sm"
								variant="secondary"
								@click="onDecline(invitation)"
							>
								{{ t('roles.decline_invitation') }}
							</Button>
						</div>
					</div>
				</div>
			</CollapsibleHeader>

			<!-- Actions (DM always, plus steward actions) -->
			<div
				v-if="actions.length"
				class="gap-050 flex flex-col"
			>
				<template
					v-for="(item, index) in actions"
					:key="index"
				>
					<hr
						v-if="item.divider"
						class="border-on-surface-disabled/25 my-050"
					/>
					<button
						v-else
						class="hover:bg-surface-elevated rounded-base outline-accent-blue-interactive flex items-center gap-150 p-150 text-left transition-colors hover:cursor-pointer focus-visible:outline-3"
						:class="item.variant"
						type="button"
						:title="item.title"
						@click="item.onClick?.()"
					>
						<Icon
							v-if="item.icon"
							size="sm"
							:type="item.icon"
						/>
						<span class="text-label-small">{{ item.label }}</span>
					</button>
				</template>
			</div>

			<!-- Shared secured rooms -->
			<CollapsibleHeader
				v-if="sharedSecuredRooms.length"
				:label="t('rooms.profile_shared_secured_rooms')"
			>
				<template #right>
					<Pill :value="sharedSecuredRooms.length" />
				</template>
				<RoomLink
					v-for="r in sharedSecuredRooms"
					:key="r.roomId"
					:room-id="r.roomId"
					:name="r.name"
				/>
			</CollapsibleHeader>

			<!-- Public rooms in common -->
			<CollapsibleHeader
				v-if="commonPublicRooms.length"
				:label="t('rooms.profile_public_rooms')"
			>
				<template #right>
					<Pill :value="commonPublicRooms.length" />
				</template>
				<RoomLink
					v-for="r in commonPublicRooms"
					:key="r.roomId"
					:room-id="r.roomId"
					:name="r.name"
				/>
			</CollapsibleHeader>
		</div>

		<!-- FABs -->
		<div
			v-if="canManage"
			class="absolute right-150 bottom-150 flex gap-100"
		>
			<FloatingActionButton
				icon="user-gear"
				:label="t('menu.admin_tools_users')"
				@click="router.push({ name: 'manage-users', query: { userId } })"
			/>
			<FloatingActionButton
				icon="key"
				:label="t('menu.admin_tools_roles')"
				@click="router.push({ name: 'manage-roles', query: { userId, roomId: room.roomId } })"
			/>
			<FloatingActionButton
				v-if="userId !== userStore.userId"
				icon="lock-open"
				:label="t('admin.ask_disclosure_title')"
				@click="showDisclosureForm = true"
			/>
		</div>

		<DisclosureRequestForm
			v-if="showDisclosureForm"
			:room-id="room.roomId"
			:user="disclosureUser"
			@close="onDisclosureFormClose"
		/>
	</div>
</template>

<script setup lang="ts">
	// Packages
	import { computed, ref, watch } from 'vue';
	import { useI18n } from 'vue-i18n';
	import { useRouter } from 'vue-router';

	// Components
	import Button from '@hub-client/components/elements/Button.vue';
	import Chip from '@hub-client/components/elements/Chip.vue';
	import FloatingActionButton from '@hub-client/components/elements/FloatingActionButton.vue';
	import Icon from '@hub-client/components/elements/Icon.vue';
	import P from '@hub-client/components/elements/P.vue';
	import Pill from '@hub-client/components/elements/Pill.vue';
	import DisclosureRequestForm from '@hub-client/components/rooms/DisclosureRequestForm.vue';
	import RoomBadge from '@hub-client/components/rooms/RoomBadge.vue';
	import UserDisplayName from '@hub-client/components/rooms/UserDisplayName.vue';
	import Avatar from '@hub-client/components/ui/Avatar.vue';
	import CollapsibleHeader from '@hub-client/components/ui/CollapsibleHeader.vue';
	import RoomLink from '@hub-client/components/ui/RoomLink.vue';
	import SidebarBackButton from '@hub-client/components/ui/SidebarBackButton.vue';

	// Composables
	import { type RoleType } from '@hub-client/composables/manage-roles.composable';
	import { useMemberRoleInvitations } from '@hub-client/composables/member-role-invitations.composable';
	import { useProfileFields } from '@hub-client/composables/profile-fields.composable';
	import { useRoleDisplay } from '@hub-client/composables/roles-display.composable';
	import { useRoles } from '@hub-client/composables/roles.composable';

	// Logic
	import { createLogger } from '@hub-client/logic/logging/Logger';
	import { type TRoleInvitation } from '@hub-client/logic/utils/roleInvitationUtils';

	// Models
	import { type MenuItem } from '@hub-client/models/components/contextMenu.models';
	import { DisclosurePurpose } from '@hub-client/models/components/signedMessages';
	import { type TExpertProfileContent } from '@hub-client/models/events/TExpertEvent';
	import type PHRoom from '@hub-client/models/rooms/PHRoom';
	import { type RoomListRoom, RoomType } from '@hub-client/models/rooms/TBaseRoom';
	import { type TUserAccount, UserPowerLevel } from '@hub-client/models/users/TUser';

	// Stores
	import { useDialog } from '@hub-client/stores/dialog';
	import { useRooms } from '@hub-client/stores/rooms';
	import { FeatureFlag, useSettings } from '@hub-client/stores/settings';
	import { useUser } from '@hub-client/stores/user';

	const props = defineProps<{
		room: PHRoom;
		userId: string;
		actions: MenuItem[];
		warned: boolean;
		banned: boolean;
		formattedTimeout: string;
	}>();

	defineEmits<{ back: [] }>();

	const { t } = useI18n();
	const rooms = useRooms();
	const settings = useSettings();
	const userStore = useUser();
	const profileFields = useProfileFields();
	const dialog = useDialog();
	const router = useRouter();
	const roles = useRoles();
	const { getStatusClasses, getStatusLabel, getTypeClasses, getTypeLabel } = useRoleDisplay();
	const { invitations, busyInvitation, failedInvitation, canAccept, accept, decline, load: reloadInvitations } = useMemberRoleInvitations(() => props.userId);
	const logger = createLogger('member-profile-panel');

	// A room is "shared" with the selected user when they have joined it too.
	// We can only inspect rooms the current (viewing) user has joined, so public
	// rooms shown here are the ones both users have in common, not the full set.
	//
	// Uses roomList, since Room objects only exist for rooms opened this session.
	// A loaded member is live and wins; otherwise fall back to the (possibly stale) room-list state events.
	const hasJoined = (entry: RoomListRoom): boolean => {
		const member = rooms.room(entry.roomId)?.getMember(props.userId);
		if (member) return member.membership === 'join';
		return entry.stateEvents.some((e) => e.type === 'm.room.member' && e.state_key === props.userId && e.content?.membership === 'join');
	};

	const sharedSecuredRooms = computed(() =>
		rooms.roomList.filter((r) => r.roomType === RoomType.PH_MESSAGES_RESTRICTED && rooms.isJoinedRoom(r.roomId) && hasJoined(r)),
	);

	const commonPublicRooms = computed(() =>
		rooms.roomList.filter(
			(r) =>
				rooms.isJoinedRoom(r.roomId) &&
				(r.roomType === RoomType.PH_MESSAGES_DEFAULT || (settings.isFeatureEnabled(FeatureFlag.forumRooms) && r.roomType === RoomType.PH_FORUM_ROOM)) &&
				hasJoined(r),
		),
	);

	// The hub-wide check the router applies to manage-users and manage-roles; it also decides who may send disclosure requests
	const canManage = computed(() => userStore.isAdmin || roles.userIsHubStewardOrHigher());

	// The form only reads the id and display name, the rest is account info the panel doesn't have
	const disclosureUser = computed<TUserAccount>(() => ({
		name: props.userId,
		displayname: userStore.userDisplayName(props.userId) ?? props.userId,
		admin: false,
		user_type: null,
		is_guest: false,
		deactivated: false,
		shadow_banned: false,
		avatar_url: '',
		creation_ts: 0,
		approved: true,
		erased: false,
		last_seen_ts: null,
		locked: false,
	}));

	const isExpertInRoom = computed(() => props.room.getPowerLevel(props.userId) >= UserPowerLevel.Expert);

	const showDisclosureForm = ref(false);
	const userDescription = ref<string>();
	const expertProfile = ref<TExpertProfileContent>();

	const invitationType = (invitation: TRoleInvitation): RoleType => {
		return invitation.purpose === DisclosurePurpose.Expert ? 'expert-invitation' : 'steward-invitation';
	};

	// The invitation's room need not be joined, so fall back to the room list and finally the id
	const roomName = (roomId: string): string => {
		return rooms.rooms[roomId]?.name || rooms.roomList.find((entry) => entry.roomId === roomId)?.name || roomId;
	};

	const onAccept = async (invitation: TRoleInvitation) => {
		const name = userStore.userDisplayName(props.userId) ?? props.userId;
		const confirm = invitation.purpose === DisclosurePurpose.Expert ? 'roles.promote_expert_confirm' : 'roles.promote_steward_confirm';
		if (await dialog.okcancel(t(confirm, { name }))) await accept(invitation);
	};

	// A request just sent shows up as a pending invitation
	const onDisclosureFormClose = () => {
		showDisclosureForm.value = false;
		reloadInvitations();
	};

	const onDecline = async (invitation: TRoleInvitation) => {
		const name = userStore.userDisplayName(props.userId) ?? props.userId;
		if (await dialog.okcancel(t('roles.reject_confirm', { name }))) await decline(invitation);
	};
	// Profile fields are not part of sync, so fetch them each time another member is opened.
	watch(
		() => props.userId,
		async (userId) => {
			// The form was opened for the previous member
			showDisclosureForm.value = false;
			userDescription.value = undefined;
			expertProfile.value = undefined;
			const [description, profile] = await Promise.allSettled([profileFields.getUserDescription(userId), profileFields.getExpertProfile(userId)]);
			// A slower answer for the previously opened member must not overwrite this one.
			if (userId !== props.userId) return;
			if (description.status === 'fulfilled') userDescription.value = description.value;
			else logger.warn('Failed to load user description:', description.reason);
			if (profile.status === 'fulfilled') expertProfile.value = profile.value;
			else logger.warn('Failed to load expert profile:', profile.reason);
		},
		{ immediate: true },
	);
</script>

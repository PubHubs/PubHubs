<template>
	<div class="flex h-full flex-col py-200">
		<SidebarHeader :title="t('roles.details')" />

		<div class="flex flex-1 flex-col gap-400 overflow-y-auto p-200">
			<!-- User info -->
			<div class="flex flex-col gap-200">
				<!-- Leads back to the user's management, where their other rooms and roles are -->
				<button
					class="hover:bg-surface-elevated rounded-base outline-accent-blue-interactive flex cursor-pointer items-center gap-200 p-100 text-left focus-visible:outline-3"
					:title="t('admin.user_details')"
					type="button"
					@click="router.push({ name: 'manage-users', query: { userId: role.userId } })"
				>
					<Avatar
						:avatar-url="userStore.userAvatar(role.userId)"
						:user-id="role.userId"
						size="lg"
					/>
					<div class="flex min-w-0 flex-col">
						<p class="truncate text-lg font-semibold">{{ role.displayName }}</p>
						<p class="text-on-surface-dim truncate text-sm italic">{{ role.userId }}</p>
					</div>
				</button>
			</div>

			<!-- Room info -->
			<CollapsibleHeader
				:label="t('roles.room')"
				:collapsible="false"
			>
				<RoomLink
					v-if="canManageRoom"
					:room-id="role.roomId"
					:name="role.roomName"
				/>
				<div
					v-else
					class="flex w-full items-center gap-100 rounded-md p-100"
				>
					<Icon
						:type="roomIcon"
						size="sm"
					/>
					<span class="truncate text-sm">{{ role.roomName }}</span>
				</div>
			</CollapsibleHeader>

			<!-- Type -->
			<CollapsibleHeader
				:label="t('roles.type')"
				:collapsible="false"
			>
				<span
					class="py-050 w-fit rounded-full px-150 text-sm"
					:class="typeClasses"
				>
					{{ typeLabel }}
				</span>
			</CollapsibleHeader>

			<!-- Status (for invitations) -->
			<CollapsibleHeader
				v-if="role.status"
				:label="t('roles.status')"
				:collapsible="false"
			>
				<span
					class="py-050 w-fit rounded-full px-150 text-sm"
					:class="statusClasses"
				>
					{{ statusLabel }}
				</span>
			</CollapsibleHeader>

			<!-- Disclosed attributes (for invitations with disclosed status) -->
			<CollapsibleHeader
				v-if="role.attributes && role.attributes.length > 0"
				:label="t('roles.disclosed_attributes')"
				:collapsible="false"
			>
				<div class="bg-surface-base rounded-base flex flex-col gap-100 p-200">
					<div
						v-for="attr in role.attributes"
						:key="attr.id"
						class="flex flex-col"
					>
						<span class="text-on-surface-dim text-xs">{{ attr.id }}</span>
						<span class="text-sm">{{ attr.rawvalue }}</span>
					</div>
				</div>
			</CollapsibleHeader>
		</div>

		<!-- Actions -->
		<div class="border-surface-elevated flex flex-col items-center gap-200 border-t p-200">
			<p
				v-if="error"
				aria-live="assertive"
				class="text-accent-red text-label-small w-full text-pretty"
				role="alert"
			>
				{{ error }}
			</p>

			<!-- Ways to get the rights a role change needs -->
			<template v-if="hasPowerLevelAction && access === 'join-required'">
				<p class="text-on-surface-dim text-label-small w-full text-pretty">
					{{ t(userStore.isAdmin ? 'roles.join_room_as_admin_required' : 'roles.join_room_required', { room: role.roomName }) }}
				</p>
				<Button
					variant="primary"
					class="w-full"
					@click="$emit('gain-access')"
				>
					{{ t(userStore.isAdmin ? 'roles.join_room_as_admin' : 'roles.join_room') }}
				</Button>
			</template>
			<template v-if="hasPowerLevelAction && access === 'power-required'">
				<p class="text-on-surface-dim text-label-small w-full text-pretty">
					{{ t(userStore.isAdmin ? 'roles.become_room_admin_required' : 'roles.not_enough_rights', { room: role.roomName }) }}
				</p>
				<Button
					v-if="userStore.isAdmin"
					variant="primary"
					class="w-full"
					@click="$emit('gain-access')"
				>
					{{ t('roles.become_room_admin') }}
				</Button>
			</template>

			<!-- Steward invitation actions -->
			<template v-if="role.type === 'steward-invitation'">
				<Button
					v-if="role.status === 'disclosed' && access === 'allowed'"
					variant="primary"
					class="w-full"
					@click="$emit('promote-steward')"
				>
					{{ t('roles.promote_to_steward') }}
				</Button>
				<Button
					variant="secondary"
					class="w-full"
					@click="$emit('reject')"
				>
					{{ t('roles.reject_invitation') }}
				</Button>
			</template>

			<!-- Expert invitation actions -->
			<template v-if="role.type === 'expert-invitation'">
				<Button
					v-if="role.status === 'disclosed' && access === 'allowed'"
					variant="primary"
					class="w-full"
					@click="$emit('promote-expert')"
				>
					{{ t('roles.promote_to_expert') }}
				</Button>
				<Button
					variant="secondary"
					class="w-full"
					@click="$emit('reject')"
				>
					{{ t('roles.reject_invitation') }}
				</Button>
			</template>

			<!-- Active steward actions -->
			<template v-if="role.type === 'active-steward' && access === 'allowed'">
				<Button
					variant="secondary"
					class="w-full"
					@click="$emit('demote')"
				>
					{{ t('roles.demote_steward') }}
				</Button>
			</template>

			<!-- Active expert actions -->
			<template v-if="role.type === 'active-expert' && access === 'allowed'">
				<Button
					variant="secondary"
					class="w-full"
					@click="$emit('remove-expert')"
				>
					{{ t('roles.remove_expert') }}
				</Button>
			</template>
		</div>
	</div>
</template>

<script lang="ts" setup>
	// Packages
	import { computed } from 'vue';
	import { useI18n } from 'vue-i18n';

	// Components
	import Button from '@hub-client/components/elements/Button.vue';
	import Icon from '@hub-client/components/elements/Icon.vue';
	import Avatar from '@hub-client/components/ui/Avatar.vue';
	import CollapsibleHeader from '@hub-client/components/ui/CollapsibleHeader.vue';
	import RoomLink from '@hub-client/components/ui/RoomLink.vue';
	import SidebarHeader from '@hub-client/components/ui/SidebarHeader.vue';

	// Composables
	import { type RoleAccess, type TRoleEntry } from '@hub-client/composables/manage-roles.composable';
	import { useRoleDisplay } from '@hub-client/composables/roles-display.composable';
	import { useRoles } from '@hub-client/composables/roles.composable';

	// Logic
	import { router } from '@hub-client/logic/core/router';

	// Models
	import { RoomType } from '@hub-client/models/rooms/TBaseRoom';
	import { UserPowerLevel } from '@hub-client/models/users/TUser';

	// Stores
	import { useRooms } from '@hub-client/stores/rooms';
	import { FeatureFlag, useSettings } from '@hub-client/stores/settings';
	import { useUser } from '@hub-client/stores/user';

	// Props
	const props = withDefaults(
		defineProps<{
			access: RoleAccess;
			error?: string | null;
			role: TRoleEntry;
		}>(),
		{
			error: null,
		},
	);

	defineEmits<{
		demote: [];
		'gain-access': [];
		'promote-steward': [];
		'promote-expert': [];
		reject: [];
		'remove-expert': [];
	}>();

	const { t } = useI18n();
	const userStore = useUser();
	const rooms = useRooms();
	const settings = useSettings();
	const { getTypeLabel, getTypeClasses, getStatusLabel, getStatusClasses } = useRoleDisplay();
	const { userPowerLevel } = useRoles();

	const typeLabel = computed(() => getTypeLabel(props.role.type));
	const typeClasses = computed(() => getTypeClasses(props.role.type));
	const statusLabel = computed(() => getStatusLabel(props.role.status));
	const statusClasses = computed(() => getStatusClasses(props.role.status));
	// As in ManageUserSidebar: only rooms the user moderates lead to room management
	const canManageRoom = computed(() => userPowerLevel(props.role.roomId) >= UserPowerLevel.Steward);
	// Same icon logic as RoomLink, for a room rendered without a link
	const roomIcon = computed(() => {
		if (rooms.roomIsSecure(props.role.roomId)) return 'shield';
		const entry = rooms.roomList.find((room) => room.roomId === props.role.roomId);
		if (settings.isFeatureEnabled(FeatureFlag.forumRooms) && entry?.roomType === RoomType.PH_FORUM_ROOM) return 'chats';
		return 'chats-circle';
	});
	// Rejecting an invitation only touches the DM, so it needs no rights in the room
	const hasPowerLevelAction = computed(
		() => (props.role.type.includes('invitation') && props.role.status === 'disclosed') || props.role.type.startsWith('active-'),
	);
</script>

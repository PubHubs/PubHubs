<template>
	<div class="flex h-full w-full flex-col">
		<div
			class="flex items-center gap-100 pb-100"
			:class="isMobile ? 'px-150' : 'px-200'"
		>
			<IconButton
				:aria-label="t('dialog.back')"
				icon="caret-left"
				size="sm"
				:title="t('dialog.back')"
				variant="secondary"
				@click="emit('close')"
			/>
			<p class="text-h3 font-headings min-w-0 flex-1 truncate font-semibold">{{ t('admin.user_perm_heading') }}</p>
		</div>

		<!-- Makes clear whose roles the rooms below show -->
		<UserBadge
			class="pb-150"
			:class="isMobile ? 'px-150' : 'px-200'"
			size="lg"
			:user-id="userId"
		/>

		<!-- Chat rooms are excluded from this page on purpose; say so instead of leaving users guessing. -->
		<p
			class="text-on-surface-dim text-label-small pb-200"
			:class="isMobile ? 'px-150' : 'px-200'"
		>
			{{ administrator ? t('admin.user_perm_public_only') : t('admin.user_perm_moderated_only') }}
		</p>

		<InlineSpinner v-if="loading" />

		<FilterableList
			v-else
			:chip-filters="chipFilters"
			:empty-text="t('admin.user_perm_no_rooms')"
			:filter-keys="['room_name']"
			:items="listUserRooms as unknown as Array<Record<string, unknown>>"
			:placeholder="t('others.search_rooms')"
			sortby="room_name"
		>
			<template #filtered="{ items }">
				<div
					class="flex flex-col gap-200"
					:class="isMobile ? 'px-150' : 'grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-0 gap-y-0'"
				>
					<div
						v-if="!isMobile"
						class="contents"
					>
						<div class="text-on-surface-dim border-surface-base border-b px-200 py-100 text-sm font-semibold">
							{{ t('roles.room') }}
						</div>
						<div class="text-on-surface-dim border-surface-base border-b px-200 py-100 text-sm font-semibold">
							{{ t('admin.user_perm_role') }}
						</div>
						<div class="border-surface-base border-b px-200 py-100" />
					</div>
					<EditUserRoomRow
						v-for="(item, idx) in items"
						:key="asRoom(item).room_id"
						:can-become-room-admin="canBecomeRoomAdmin(asRoom(item))"
						:disabled="savingRoomId !== null"
						:error="rowError[asRoom(item).room_id]"
						:joined="adminJoinedRooms.includes(asRoom(item).room_id)"
						:locked="isLocked(asRoom(item))"
						:locked-reason="lockedReason(asRoom(item))"
						:odd="idx % 2 === 0"
						:room="asRoom(item)"
						:saved="rowSaved[asRoom(item).room_id]"
						:saving="savingRoomId === asRoom(item).room_id"
						:user-id="userId"
						@acted="load({ silent: true })"
						@select="emit('select-room')"
						@become-room-admin="becomeRoomAdmin(asRoom(item))"
						@change-role="(powerLevel) => onRoleChange(asRoom(item), powerLevel)"
					/>
				</div>
			</template>
		</FilterableList>
	</div>
</template>

<script lang="ts" setup>
	// Packages
	import { computed, onMounted, ref, watch } from 'vue';
	import { useI18n } from 'vue-i18n';

	// Components
	import IconButton from '@hub-client/components/elements/IconButton.vue';
	import EditUserRoomRow from '@hub-client/components/forms/EditUserRoomRow.vue';
	import FilterableList from '@hub-client/components/ui/FilterableList.vue';
	import InlineSpinner from '@hub-client/components/ui/InlineSpinner.vue';
	import UserBadge from '@hub-client/components/ui/UserBadge.vue';

	// Composables
	import { hasModerationActions } from '@hub-client/composables/moderation/member-moderation.composable';
	import { usePowerLevels } from '@hub-client/composables/usePowerLevels';
	import { useUserRooms } from '@hub-client/composables/useUserRooms';

	// Logic
	import { APIService } from '@hub-client/logic/core/apiService';

	// Models
	import { type Administrator } from '@hub-client/models/hubmanagement/models/admin';
	import { type UserRoomPermission } from '@hub-client/models/hubmanagement/types/roomPerm';
	import { UserPowerLevel } from '@hub-client/models/users/TUser';

	import { useMatrixService } from '@hub-client/services/matrix.service';

	// Stores
	import { useDialog } from '@hub-client/stores/dialog';
	import { usePubhubsStore } from '@hub-client/stores/pubhubs';
	import { useRooms } from '@hub-client/stores/rooms';
	import { useSettings } from '@hub-client/stores/settings';
	import { useUser } from '@hub-client/stores/user';

	// Props
	// Without an administrator the current user is a steward, who can only manage the rooms they moderate.
	const props = withDefaults(
		defineProps<{
			administrator?: Administrator | null;
			userId: string;
		}>(),
		{
			administrator: null,
		},
	);

	const emit = defineEmits<{
		close: [];
		'select-room': [];
	}>();
	const { t } = useI18n();
	const dialog = useDialog();
	const pubhubs = usePubhubsStore();
	const { powerLevel } = usePowerLevels();
	const user = useUser();
	const rooms = useRooms();
	const settings = useSettings();
	const matrixService = useMatrixService();

	// Stewards can't use the admin API, so their rooms come from the local room list
	const { visibleRooms: moderatedRooms } = useUserRooms(
		computed(() => props.userId),
		computed(() => false),
	);

	const isMobile = computed(() => settings.isMobileState);

	const loading = ref(true);
	const listUserRooms = ref<UserRoomPermission[]>([]);
	const adminJoinedRooms = ref<string[]>([]);

	// Role changes apply per row, immediately. savedPl holds the last backend-confirmed power level
	// per room so a failed change can be reverted to reality instead of what the dropdown claims.
	const savedPowerLevel = ref<Record<string, number>>({});
	// One save at a time: every row's dropdown is disabled while it runs, so no change gets dropped
	const savingRoomId = ref<string | null>(null);
	const rowSaved = ref<Record<string, boolean>>({});
	const rowError = ref<Record<string, string>>({});

	const chipFilters = computed(() => [
		{
			label: t('admin.user_perm_filter_actions'),
			predicate: (item: Record<string, unknown>) => hasActions(asRoom(item)),
		},
		{
			label: t('roles.filter_stewards'),
			predicate: (item: Record<string, unknown>) => asRoom(item).room_pl >= UserPowerLevel.Steward,
		},
		{
			label: t('roles.filter_experts'),
			predicate: (item: Record<string, unknown>) => asRoom(item).room_pl >= UserPowerLevel.Expert && asRoom(item).room_pl < UserPowerLevel.Steward,
		},
	]);

	const asRoom = (item: Record<string, unknown>): UserRoomPermission => item as unknown as UserRoomPermission;

	/**
	 * @param options.silent - Refresh in place, keeping the list, its search and the rows' feedback on screen
	 */
	const load = async ({ silent = false } = {}) => {
		if (!silent) {
			loading.value = true;
			rowSaved.value = {};
			rowError.value = {};
		}
		try {
			if (props.administrator) {
				const roomsPerm = await props.administrator.showUserPermissions(props.userId);
				// Only display public rooms and not chat.
				listUserRooms.value = roomsPerm.filter((room) => room.public === true);

				const joinedRooms = await APIService.adminListJoinedRoomId(user.userId ?? '');
				adminJoinedRooms.value = joinedRooms.joined_rooms;
			} else {
				listUserRooms.value = moderatedRoomsOfUser();
				adminJoinedRooms.value = listUserRooms.value.map((room) => room.room_id);
			}
			savedPowerLevel.value = Object.fromEntries(listUserRooms.value.map((room) => [room.room_id, Number(room.room_pl)]));
			listUserRooms.value.forEach((room) => rooms.ensureRoomFromSdk(room.room_id));
		} finally {
			loading.value = false;
		}
	};

	/**
	 * Rooms (except chats) the user has joined and the current user moderates, with both their power levels.
	 */
	const moderatedRoomsOfUser = (): UserRoomPermission[] =>
		moderatedRooms.value.map(({ roomId, name }) => ({
			room_id: roomId,
			room_name: name,
			room_pl: powerLevel(roomId, props.userId),
			public: true,
			admin_permission: powerLevel(roomId),
		}));

	const onRoleChange = async (room: UserRoomPermission, newPl: number) => {
		const roomId = room.room_id;
		const prevPl = savedPowerLevel.value[roomId];
		if (newPl === prevPl || savingRoomId.value !== null) return;
		room.room_pl = newPl;

		if (props.userId !== user.userId || newPl >= prevPl) {
			await saveRole(room);
			return;
		}

		if (!(await dialog.okcancel(t('roles.demote_self_confirm', { room: room.room_name })))) {
			room.room_pl = prevPl;
			return;
		}
		if (await saveRole(room)) {
			// The rooms listed here depend on the current user's own roles, which just changed.
			emit('close');
		}
	};

	/**
	 * @returns whether the change was saved
	 */
	const saveRole = async (room: UserRoomPermission): Promise<boolean> => {
		const roomId = room.room_id;
		const newPl = Number(room.room_pl);
		const prevPl = savedPowerLevel.value[roomId];

		delete rowSaved.value[roomId];
		delete rowError.value[roomId];
		savingRoomId.value = roomId;

		// Permissions can only be changed from inside the room, so join temporarily when needed.
		const wasMember = adminJoinedRooms.value.includes(roomId);
		try {
			if (!wasMember) {
				await pubhubs.joinRoom(roomId);
			}
			if (props.administrator) {
				await props.administrator.changePermission(props.userId, roomId, newPl);
			} else {
				await matrixService.setPowerLevel(roomId, props.userId, newPl);
			}
			savedPowerLevel.value[roomId] = newPl;
			rowSaved.value[roomId] = true;
			return true;
		} catch {
			room.room_pl = prevPl;
			rowError.value[roomId] = props.administrator ? t('admin.not_admin_perm_msg') : t('admin.user_perm_change_failed');
			return false;
		} finally {
			if (!wasMember) {
				try {
					await pubhubs.leaveRoom(roomId);
				} catch {
					// The temporary join may not have succeeded; nothing to clean up then.
				}
			}
			savingRoomId.value = null;
		}
	};

	/**
	 * Lets a hub admin take over a room, e.g. to moderate a member in it: joining alone leaves them at power level 0.
	 */
	const becomeRoomAdmin = async (room: UserRoomPermission) => {
		const roomId = room.room_id;
		delete rowSaved.value[roomId];
		delete rowError.value[roomId];
		savingRoomId.value = roomId;
		try {
			const newPowerLevel = await APIService.takeOverRoom(roomId);
			if (!adminJoinedRooms.value.includes(roomId)) {
				// joinRoom reports its own failures (by going to the error page), only stop here
				if ((await pubhubs.joinRoom(roomId)) !== 0) return;
				adminJoinedRooms.value.push(roomId);
			}
			room.admin_permission = newPowerLevel;
			if (newPowerLevel < UserPowerLevel.Admin) rowError.value[roomId] = t('roles.made_room_admin_below_admin', { room: room.room_name });
		} catch {
			rowError.value[roomId] = t('roles.make_room_admin_failed', { room: room.room_name });
		} finally {
			savingRoomId.value = null;
		}
	};

	// The room's power levels keep a hub admin who left the room as admin, but only a member can use those rights
	const canBecomeRoomAdmin = (room: UserRoomPermission) =>
		!!props.administrator && (room.admin_permission < UserPowerLevel.Admin || !adminJoinedRooms.value.includes(room.room_id));

	// The rooms whose row offers an action button, leaving out the link to the roles page
	const hasActions = (room: UserRoomPermission) =>
		canBecomeRoomAdmin(room) || hasModerationActions(rooms.rooms[room.room_id], props.userId, user.userId, powerLevel(room.room_id));

	// Matrix doesn't let a steward lower someone else at their own level, so stewards can't change other stewards.
	const isLocked = (room: UserRoomPermission) => {
		if (room.room_pl === UserPowerLevel.Admin) return true;
		return !props.administrator && props.userId !== user.userId && room.room_pl >= room.admin_permission;
	};

	const lockedReason = (room: UserRoomPermission) =>
		room.room_pl === UserPowerLevel.Admin ? t('admin.user_perm_room_admin_locked') : t('admin.user_perm_steward_locked');

	onMounted(() => load());

	watch(
		() => props.userId,
		() => load(),
	);
	// A steward's list comes from synced state, which only shows a kick or ban once sync delivers it
	watch(moderatedRooms, () => {
		if (!props.administrator && !loading.value && savingRoomId.value === null) load({ silent: true });
	});
</script>

<template>
	<!-- Clicks on the row's own controls are theirs; only the rest of the row opens the details -->
	<div
		class="group col-span-full cursor-pointer"
		:class="isMobile ? 'rounded-base bg-surface-base hover:bg-surface-elevated flex flex-col gap-150 p-200' : 'grid grid-cols-subgrid'"
		tabindex="0"
		@click="onRowClick"
		@keydown.enter.self.prevent="emit('select')"
		@keydown.space.self.prevent="emit('select')"
	>
		<!-- Room -->
		<div
			:class="[cellClass, isMobile ? '' : 'min-w-0']"
			:title="room.room_name"
		>
			<div class="min-w-0">
				<p class="truncate font-semibold">{{ room.room_name }}</p>
				<p
					v-if="error"
					aria-live="assertive"
					class="text-accent-red text-label-small text-pretty"
					role="alert"
				>
					{{ error }}
				</p>
			</div>
		</div>

		<!-- Role -->
		<div :class="[cellClass, 'gap-100']">
			<span
				v-if="locked"
				class="border-accent-steward text-accent-steward text-label-tiny rounded-base px-075 py-025 border-2 uppercase"
				:title="lockedReason"
				>{{ roles.getRoleByPowerLevel(room.room_pl) }}</span
			>
			<div
				v-else
				@click.stop
			>
				<DropDown
					:clearable="false"
					:disabled="disabled"
					inline
					:model-value="room.room_pl"
					:options="powerLevelOptions"
					:transformer="roleTransformer"
					@update:model-value="(value: unknown) => emit('change-role', Number(value))"
				/>
			</div>
			<InlineSpinner v-if="saving" />
			<Icon
				v-else-if="saved"
				class="text-accent-primary"
				size="sm"
				:title="t('admin.user_perm_saved')"
				type="check"
			/>
		</div>

		<!-- Actions -->
		<div :class="[cellClass, 'flex-wrap gap-100', isMobile ? '' : 'justify-end']">
			<FloatingActionButton
				v-if="canBecomeRoomAdmin"
				color="steward"
				:disabled="disabled"
				icon="arrow-circle-up"
				:label="t(joined ? 'roles.become_room_admin' : 'roles.join_room_as_admin')"
				size="sm"
				@click="emit('become-room-admin')"
			/>
			<FloatingActionButton
				v-if="hasRole"
				icon="key"
				:label="t('menu.admin_tools_roles')"
				size="sm"
				@click="router.push({ name: 'manage-roles', query: { userId, roomId: room.room_id } })"
			/>
			<FloatingActionButton
				v-for="action in actions"
				:key="action.label"
				:color="actionColor(action)"
				:icon="action.icon"
				:label="action.label"
				size="sm"
				:title="action.title"
				@click="runAction(action)"
			/>
		</div>

		<!-- Dialogs for the actions above; clicks in them don't belong to the row -->
		<div
			class="contents"
			@click.stop
		>
			<IssueCardDialog
				v-if="yellowCardDialog.visible"
				card-type="yellow"
				@close="yellowCardDialog.visible = false"
				@submit="(reason: string) => afterAction(onYellowCardDialogSubmit(reason))"
			/>
			<IssueCardDialog
				v-if="redCardDialog.visible"
				card-type="red"
				@close="redCardDialog.visible = false"
				@submit="(reason: string) => afterAction(onRedCardDialogSubmit(reason))"
			/>
			<IssueTimeoutDialog
				v-if="timeoutDialog.visible"
				:member-id="timeoutDialog.memberId"
				@close="timeoutDialog.visible = false"
				@submit="(minutes: number, reason: string) => afterAction(onTimeoutDialogSubmit(minutes, reason))"
			/>
			<KickDialog
				v-if="kickDialog.visible"
				:member-id="kickDialog.memberId"
				@close="kickDialog.visible = false"
				@submit="(reason: string) => afterAction(onKickDialogSubmit(reason))"
			/>
		</div>
	</div>
</template>

<script lang="ts" setup>
	// Packages
	import { computed } from 'vue';
	import { useI18n } from 'vue-i18n';

	// Components
	import FloatingActionButton from '@hub-client/components/elements/FloatingActionButton.vue';
	import Icon from '@hub-client/components/elements/Icon.vue';
	import IssueTimeoutDialog from '@hub-client/components/forms/IssueTimeoutDialog.vue';
	import KickDialog from '@hub-client/components/forms/KickDialog.vue';
	import DropDown from '@hub-client/components/forms/elements/DropDown.vue';
	import IssueCardDialog from '@hub-client/components/forms/issueCardDialog.vue';
	import InlineSpinner from '@hub-client/components/ui/InlineSpinner.vue';

	// Composables
	import { useMemberModeration } from '@hub-client/composables/moderation/member-moderation.composable';
	import { useRoles } from '@hub-client/composables/roles.composable';

	// Logic
	import { router } from '@hub-client/logic/core/router';

	// Models
	import { ContextVariant, type MenuItem } from '@hub-client/models/components/contextMenu.models';
	import { type UserRoomPermission } from '@hub-client/models/hubmanagement/types/roomPerm';
	import { UserPowerLevel } from '@hub-client/models/users/TUser';
	import { type FieldOption } from '@hub-client/models/validation/TFormOption';

	// Stores
	import { useRooms } from '@hub-client/stores/rooms';
	import { useSettings } from '@hub-client/stores/settings';

	// Props
	const props = withDefaults(
		defineProps<{
			canBecomeRoomAdmin?: boolean;
			disabled?: boolean;
			error?: string;
			joined?: boolean;
			locked?: boolean;
			lockedReason?: string;
			odd?: boolean;
			room: UserRoomPermission;
			saved?: boolean;
			saving?: boolean;
			userId: string;
		}>(),
		{
			canBecomeRoomAdmin: false,
			disabled: false,
			error: undefined,
			joined: true,
			locked: false,
			lockedReason: undefined,
			odd: false,
			saved: false,
			saving: false,
		},
	);

	const emit = defineEmits<{
		acted: [];
		'become-room-admin': [];
		'change-role': [powerLevel: number];
		select: [];
	}>();

	// Room admin (100) is deliberately not offered; rooms need exactly one admin, the creator.
	const powerLevelOptions = [UserPowerLevel.User, UserPowerLevel.Expert, UserPowerLevel.Steward];

	const variantColors: Partial<Record<ContextVariant, string>> = {
		[ContextVariant.delicate]: 'error',
		[ContextVariant.yellow]: 'yellow',
		[ContextVariant.steward]: 'steward',
	};

	const { t } = useI18n();
	const roles = useRoles();
	const rooms = useRooms();
	const settings = useSettings();

	// Only rooms the current user has joined are synced, and those are the only ones whose moderation state is known
	const { moderationItems, yellowCard, redCard, kick, timeout } = useMemberModeration(computed(() => rooms.rooms[props.room.room_id]));
	const { yellowCardDialog, onYellowCardDialogSubmit } = yellowCard;
	const { redCardDialog, onRedCardDialogSubmit } = redCard;
	const { kickDialog, onKickDialogSubmit } = kick;
	const { timeoutDialog, onTimeoutDialogSubmit } = timeout;

	const isMobile = computed(() => settings.isMobileState);
	const actions = computed(() => moderationItems(props.userId, { whisper: false }));
	// The roles page lists experts and stewards; room admins aren't managed there
	const hasRole = computed(() => {
		const powerLevel = Number(props.room.room_pl);
		return powerLevel >= UserPowerLevel.Expert && powerLevel < UserPowerLevel.Admin;
	});
	const cellClass = computed(() =>
		isMobile.value
			? 'flex items-center'
			: ['border-surface-base group-hover:bg-surface-base flex min-h-800 items-center border-b px-200 py-150', props.odd ? 'bg-surface-sunken' : ''],
	);

	const roleTransformer = (value: number): FieldOption => {
		if (value === UserPowerLevel.User) return { label: t('admin.title_user'), value: String(UserPowerLevel.User) };
		if (value === UserPowerLevel.Expert) return { label: t('expert.expert'), value: String(UserPowerLevel.Expert) };
		if (value === UserPowerLevel.Steward) return { label: t('admin.title_steward'), value: String(UserPowerLevel.Steward) };
		return { label: String(value), value: String(value) };
	};

	/**
	 * Tells the form once an action went through, since a kick or ban takes the room off the user's list.
	 */
	const afterAction = async (action: Promise<unknown>) => {
		await action;
		emit('acted');
	};

	// Most actions only open their dialog, which reports back on submit; the revokes act straight away
	const runAction = (action: MenuItem) => {
		const result: unknown = action.onClick?.();
		if (result instanceof Promise) afterAction(result);
	};

	const onRowClick = (event: MouseEvent) => {
		if ((event.target as HTMLElement).closest('button, a, input')) return;
		emit('select');
	};

	const actionColor = (action: MenuItem) => (action.variant && variantColors[action.variant]) || 'primary';
</script>

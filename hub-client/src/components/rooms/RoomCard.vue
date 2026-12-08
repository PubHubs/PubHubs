<template>
	<div
		role="article"
		class="bg-surface-base border-surface-elevated rounded-base @container flex w-full flex-col justify-between gap-200 border-3 p-300 shadow"
	>
		<div class="flex items-center gap-100">
			<Icon
				v-if="isSecuredRoom()"
				type="shield"
			/>
			<Icon
				v-else-if="isForumRoom()"
				type="chats"
			/>
			<H2 class="line-clamp-2">{{ room.name }}</H2>
		</div>

		<div class="h-800">
			<P class="line-clamp-2">{{ room.topic }}</P>
		</div>

		<div class="flex w-full flex-col gap-200 @sm:flex-row @sm:items-end @sm:justify-between">
			<div class="text-on-surface-dim text-label flex flex-wrap items-center gap-100">
				<div class="flex items-center gap-100">
					<Icon
						type="user"
						size="sm"
					></Icon>
					<span class="truncate whitespace-nowrap">{{ memberCount }}</span>
				</div>
				<div
					v-if="timestamp"
					class="flex items-center gap-100"
				>
					<Icon
						type="clock"
						size="sm"
					></Icon>
					<span>{{ timestamp.toLocaleDateString() }}</span>
				</div>
			</div>

			<div class="shrink-0">
				<Button
					v-if="isMember"
					:title="t('rooms.already_joined')"
					class="w-full whitespace-nowrap @sm:w-fit"
					@click="enterRoom"
				>
					{{ t('rooms.already_joined') }}
				</Button>
				<Button
					v-else-if="isSecured"
					class="w-full whitespace-nowrap @sm:w-fit"
					:title="t('rooms.view_access_requirements')"
					variant="primary"
					@click="joinSecureRoom"
				>
					{{ t('rooms.view_access_requirements') }}
				</Button>
				<Button
					v-else
					class="w-full whitespace-nowrap @sm:w-fit"
					:title="t('rooms.join_room')"
					@click="joinRoom"
				>
					{{ t('rooms.join_room') }}
				</Button>
			</div>
		</div>

		<RoomLoginDialog
			v-model:dialog-open="dialogOpen"
			title="rooms.join_room"
			message="rooms.required_attributes"
			:message-values="[]"
			:secured="true"
		/>
	</div>
</template>

<script setup lang="ts">
	// Packages
	import { computed, ref } from 'vue';
	import { useI18n } from 'vue-i18n';
	import { useRouter } from 'vue-router';

	// Components
	import Button from '@hub-client/components/elements/Button.vue';
	import H2 from '@hub-client/components/elements/H2.vue';
	import Icon from '@hub-client/components/elements/Icon.vue';
	import P from '@hub-client/components/elements/P.vue';
	import RoomLoginDialog from '@hub-client/components/ui/RoomLoginDialog.vue';

	import { RoomType } from '@hub-client/models/rooms/TBaseRoom';
	import { type TPublicRoom } from '@hub-client/models/rooms/TPublicRoom';

	// Stores
	import { usePubhubsStore } from '@hub-client/stores/pubhubs';
	import { useRooms } from '@hub-client/stores/rooms';
	import { FeatureFlag, useSettings } from '@hub-client/stores/settings';

	// Setup
	const props = withDefaults(
		defineProps<{
			isSecured?: boolean;
			room: TPublicRoom & { num_joined_members?: number }; // missing from TPublicRoom
			timestamp?: Date;
		}>(),
		{
			isSecured: false,
			timestamp: undefined,
		},
	);

	const { t } = useI18n();
	const router = useRouter();
	const pubhubsStore = usePubhubsStore();
	const roomsStore = useRooms();

	const isMember = computed(() => roomsStore.isJoinedRoom(props.room.room_id));

	// Compute member count string
	const memberCount = computed(() => {
		const joined = props.room.num_joined_members ?? 0;
		const count = props.isSecured ? joined - 1 : joined;
		const label = count === 1 ? t('rooms.member') : t('rooms.members');
		return `${count} ${label}`;
	});

	const dialogOpen = ref<string | null>(null);

	const joinRoom = async () => {
		const result = await pubhubsStore.joinRoom(props.room.room_id);
		if (result === -1) return;
		router.push({ name: 'room', params: { id: props.room.room_id } });
	};

	const enterRoom = () => {
		router.push({ name: 'room', params: { id: props.room.room_id } });
	};

	const joinSecureRoom = () => {
		dialogOpen.value = props.room.room_id;
	};

	const isForumRoom = () => {
		const settings = useSettings();
		if (!settings.isFeatureEnabled(FeatureFlag.forumRooms)) return false;
		const isForum = roomsStore.getPublicRoom(props.room.room_id)?.room_type === RoomType.PH_FORUM_ROOM;
		return isForum;
	};
	const isSecuredRoom = () => {
		return roomsStore.publicRoomIsSecure(props.room.room_id);
	};
</script>

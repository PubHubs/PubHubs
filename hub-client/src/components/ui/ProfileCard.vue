<template>
	<div class="bg-surface rounded-base relative min-h-full overflow-hidden">
		<div class="relative">
			<div class="bg-on-surface-dim absolute top-0 left-0 h-[50%] w-full" />
			<div class="relative z-10 flex items-end justify-between px-200 py-200">
				<Avatar
					:avatar-url="userStore.userAvatar(userId ? userId : event.sender)"
					class="rounded-full object-cover shadow-md ring-2 ring-white ring-offset-1"
					:user-id="userId ? userId : event.sender"
				/>
				<div
					v-if="
						userStore.userId !== (userId ? userId : event.sender) &&
						props.room?.getPowerLevel(userId ? userId : event.sender) !== UserPowerLevel.Steward
					"
					class="bg-surface-base mb-100 rounded-md p-[2%]"
				>
					<Button
						class="bg-on-surface-dim cursor-pointer"
						@click.once="userStore.goToUserRoom(userId ? userId : event.sender)"
					>
						<Icon type="envelope" />
					</Button>
				</div>
			</div>
		</div>
		<RoomBadge
			:room-id="event.room_id ?? ''"
			:user="userId ? userId : event.sender"
		/>
		<div class="py-050 px-200">
			<UserDisplayName
				:choose-color="false"
				:show-display-name="false"
				:user-display-name="userStore.userDisplayName(userId ? userId : event.sender)"
				:user-id="userId ? userId : event.sender"
			/>
			<UserDisplayName
				:choose-color="false"
				:show-pseudonym="false"
				:user-display-name="userStore.userDisplayName(userId ? userId : event.sender)"
				:user-id="userId ? userId : event.sender"
			/>
		</div>
	</div>
</template>

<script lang="ts" setup>
	// Components
	import Button from '@hub-client/components/elements/Button.vue';
	import Icon from '@hub-client/components/elements/Icon.vue';
	import RoomBadge from '@hub-client/components/rooms/RoomBadge.vue';
	import UserDisplayName from '@hub-client/components/rooms/UserDisplayName.vue';
	import Avatar from '@hub-client/components/ui/Avatar.vue';

	// Models
	import { type TMessageEvent } from '@hub-client/models/events/TMessageEvent';
	import PHRoom from '@hub-client/models/rooms/PHRoom';
	import { UserPowerLevel } from '@hub-client/models/users/TUser';

	// Stores
	import { useUser } from '@hub-client/stores/user';

	const props = defineProps({
		event: {
			type: Object as () => TMessageEvent,
			required: true,
		},
		room: {
			type: PHRoom,
			require: false,
			default: undefined,
		},
		userId: {
			type: String,
			require: false,
			default: undefined,
		},
	});

	const userStore = useUser();
</script>

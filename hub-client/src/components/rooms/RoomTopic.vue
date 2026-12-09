<template>
	<span v-if="DirectRooms.includes(room?.type as RoomType)">
		{{ $t('rooms.private_members') }}
		<PrivateRoomMembersList :members="(room?.getOtherJoinedAndInvitedMembers() ?? []) as import('matrix-js-sdk').RoomMember[]" />
	</span>
	<span v-else>{{ room?.topic }}</span>
</template>

<script lang="ts" setup>
	// Components
	import PrivateRoomMembersList from '@hub-client/components/rooms/PrivateRoomMembersList.vue';

	// Models
	import PHRoom from '@hub-client/models/rooms/PHRoom';
	import { DirectRooms, type RoomType } from '@hub-client/models/rooms/TBaseRoom';

	defineProps({
		room: {
			type: PHRoom,
			default: undefined,
		},
	});
</script>

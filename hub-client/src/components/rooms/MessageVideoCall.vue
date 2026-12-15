<template>
	<div class="gap-050 flex items-center wrap-break-word">
		<div class="overflow-hidden text-ellipsis">
			{{ isStartMessage && callEnded ? t('videocall.state.ended') : t(`videocall.state.${props.event.content.videocallstate}`) }}
		</div>
		<VideoCallButton
			v-if="isStartMessage && !callEnded && !inCall && hubSettings.videocallAvailable"
			:is-start-button="false"
			@click="JoinVideoCall()"
		></VideoCallButton>
	</div>
	<div v-if="isStartMessage && callEnded">{{ t('videocall.duration') }}: {{ duration }}</div>
</template>

<script setup lang="ts">
	import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
	import { useI18n } from 'vue-i18n';
	import { useRouter } from 'vue-router';

	import VideoCallButton from '@hub-client/components/ui/VideoCallButton.vue';

	import { PubHubsMgType, VideocallStateType } from '@hub-client/logic/core/events';

	import { RelationType } from '@hub-client/models/constants';
	import { type TMessageEvent, type TVideoCallMessageEventContent } from '@hub-client/models/events/TMessageEvent';
	import { MatrixRTCSessionEvent } from '@hub-client/models/matrix/TMatrix';

	import { useHubSettings } from '@hub-client/stores/hub-settings';
	import { useRooms } from '@hub-client/stores/rooms';
	import useVideoCall from '@hub-client/stores/videoCall';
	import { useMatrixService } from '@hub-client/services/matrix.service';

	const props = defineProps<{
		event: TMessageEvent<TVideoCallMessageEventContent>;
		roomId: string;
	}>();

	const router = useRouter();
	const rooms = useRooms();
	const videoCall = useVideoCall();
	const hubSettings = useHubSettings();
	const { t } = useI18n();

	// Hide the join button for the call you are already sitting in, thread root included.
	const inCall = computed(() => !!videoCall.livekit_room);
	const callEnded = ref(false);
	const duration = ref<string | undefined>(undefined);
	const currentRoom = rooms.currentRoom;
	const rtcSession = currentRoom?.getMatrixRTCSession();

	// Only the start message of a call (in the main timeline, also in DMs) shows Join, the ended state and the duration.
	// Joined/Left messages (in the thread, or in the main timeline of a DM) just show their own state.
	const isStartMessage = computed(
		() => props.event.content?.['m.relates_to']?.rel_type !== RelationType.Thread && props.event.content.videocallstate === VideocallStateType.Started,
	);

	// Timestamp of the end event when fetched from the server (pagination does not fill related events)
	const fetchedEndTs = ref<number | undefined>(undefined);

	watch(
		() => [currentRoom?.relatedEventsRevision.count, currentRoom?.latestVideoCall.eventId],
		() => {
			if (isStartMessage.value) checkHasCallEnded();
		},
	);

	function onMemberShipsChanged() {
		if (isStartMessage.value) checkHasCallEnded();
	}

	async function JoinVideoCall() {
		// check if there is a current call
		if (!currentRoom) return;

		await router.push({ name: 'videocall' });
	}

	onMounted(async () => {
		if (isStartMessage.value) {
			rtcSession?.on(MatrixRTCSessionEvent.MembershipsChanged, onMemberShipsChanged);
			await fetchEndEvent();
			await checkHasCallEnded();
			// A running call while this tab thinks calls are off: the hub admin may have switched them on since, so re-read the flags and let the Join button appear.
			if (!callEnded.value && !hubSettings.videocallAvailable) void hubSettings.fetchHubInfo();
		}
	});

	onUnmounted(() => {
		if (isStartMessage.value) {
			rtcSession?.off(MatrixRTCSessionEvent.MembershipsChanged, onMemberShipsChanged);
		}
	});

	// Earliest end event among the live related events (sorted oldest first); two last leavers at once may both send one.
	function getEndTimestamp(): number | undefined {
		return currentRoom?.getRelatedEvents(props.event.event_id).find((e) => e.type === PubHubsMgType.VideoCallEnded)?.timestamp;
	}

	/**
	 * The end event of this call may not be loaded live (e.g. after scrolling back), so ask the server once.
	 * On failure checkHasCallEnded falls back to 'Duration: Unknown'.
	 */
	async function fetchEndEvent() {
		if (getEndTimestamp() !== undefined) return;
		try {
			const result = await useMatrixService().relations(
				props.roomId,
				props.event.event_id,
				RelationType.Reference,
				undefined,
				PubHubsMgType.VideoCallEnded,
			);
			if (result.events.length) fetchedEndTs.value = Math.min(...result.events.map((e) => e.getTs()));
		} catch {
			// fallback in checkHasCallEnded
		}
	}

	async function checkHasCallEnded() {
		if (!currentRoom) return;

		// Ended: the last leaver sent an end event referencing this start message
		const endTs = getEndTimestamp() ?? fetchedEndTs.value;
		if (endTs !== undefined) {
			duration.value = calculateDuration(props.event.origin_server_ts, endTs);
			callEnded.value = true;
			return;
		}
		// catch all ended videocalls and calculate their duration
		const relatedEvents = currentRoom.getRelatedEvents(props.event.event_id);
		for (const event of relatedEvents) {
			const newContent = event.event.content as TVideoCallMessageEventContent;
			if (
				props.event.event_id !== event.event.event_id &&
				newContent.msgtype === PubHubsMgType.VideoCall &&
				newContent.videocallstate === VideocallStateType.Ended
			) {
				duration.value = calculateDuration(props.event.origin_server_ts, newContent.timestamp);
				callEnded.value = true;
				return; // need to return from the method, therefore the for-loop
			}
		}

		const mostRecentVideoCallMessage = currentRoom.getLastVideoCallTimeLineEvent();
		const isOldMessage = props.event.event_id !== mostRecentVideoCallMessage?.event.event_id;

		if (isOldMessage) {
			callEnded.value = true;
			if (!duration.value) duration.value = 'Unknown';
			return;
		}

		await currentRoom.refreshCallActive();
		if (!currentRoom.callActive) {
			callEnded.value = true;
			if (!duration.value) duration.value = 'Unknown';
		} else {
			callEnded.value = false;
		}
	}

	function calculateDuration(start: number, end: number): string {
		if (!start || !end) {
			return 'Unknown';
		}
		const duration = end - start;
		const minutes = Math.floor(duration / 60000);
		const seconds = Math.round((duration % 60000) / 1000);
		return (seconds === 60 ? minutes + 1 + ':00' : minutes + ' minutes, ' + (seconds < 10 ? '0' : '') + seconds) + ' seconds';
	}
</script>

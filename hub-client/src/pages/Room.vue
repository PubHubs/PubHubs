<template>
	<div class="flex h-full flex-col">
		<template v-if="rooms.currentRoomExists">
			<div
				v-if="isLoading"
				class="flex h-full w-full items-center justify-center"
			>
				<InlineSpinner />
			</div>
			<!-- Shared Header -->
			<div
				v-else
				class="border-on-surface-disabled/25 flex h-1000 shrink-0 items-center justify-between gap-200 border-b-2"
				:class="isMobile ? 'p-150 pl-700' : 'p-200 pl-400'"
				data-testid="roomheader"
			>
				<!-- Left: Room info -->
				<div
					v-if="rooms.currentRoom"
					class="relative flex min-w-0 flex-1 items-center gap-150 overflow-hidden"
					data-testid="roomtype"
				>
					<Icon
						v-if="!notPrivateRoom()"
						type="caret-left"
						data-testid="back"
						class="cursor-pointer"
						@click="router.push({ name: 'direct-msg' })"
					/>
					<Icon
						v-if="notPrivateRoom()"
						:type="rooms.currentRoom.isSecuredRoom() ? 'shield' : rooms.currentRoom.isForumRoom() ? 'chats' : 'chats-circle'"
					/>
					<div
						v-context-menu="
							!rooms.currentRoom.isDirectMessageRoom()
								? (evt: any) => openMenu(evt, [{ label: t('menu.copy_room_url'), icon: 'copy', onClick: () => copyRoomUrl() }])
								: undefined
						"
						class="group relative min-w-0 overflow-hidden"
					>
						<H3 class="text-on-surface flex min-w-0">
							<TruncatedText class="font-headings font-semibold">
								<PrivateRoomHeader
									v-if="room?.isPrivateRoom()"
									:room="room"
									:members="room.getOtherJoinedAndInvitedMembers()"
								/>
								<GroupRoomHeader
									v-else-if="room?.isGroupRoom()"
									:room="room"
									:members="room.getOtherJoinedAndInvitedMembers()"
								/>
								<AdminContactRoomHeader
									v-else-if="room?.isAdminContactRoom()"
									:room="room"
									:members="room.getOtherJoinedAndInvitedMembers()"
								/>
								<RoomName
									v-else
									:room="rooms.currentRoom"
								/>
							</TruncatedText>
						</H3>
					</div>
				</div>

				<!-- Right: Sidebar controls -->
				<div class="flex items-center gap-100">
					<RoomHeaderButtons>
						<!-- Sidebar toggles (hidden on forum feed) -->
						<template v-if="!room?.isForumRoom() || props.topicId">
							<!-- Search -->
							<GlobalBarButton
								type="magnifying-glass"
								:selected="sidebar.activeTab.value === SidebarTab.Search"
								:aria-label="t('others.search_room')"
								:title="t('others.search_room')"
								@click="sidebar.toggleTab(SidebarTab.Search)"
							/>

							<!-- Room library -->
							<GlobalBarButton
								v-if="settings.isFeatureEnabled(FeatureFlag.roomLibrary)"
								type="folder-simple"
								:selected="sidebar.activeTab.value === SidebarTab.Library"
								:aria-label="t('roomlibrary.library')"
								:title="t('roomlibrary.library')"
								@click="sidebar.toggleTab(SidebarTab.Library)"
							/>

							<!-- Members -->
							<GlobalBarButton
								v-if="hasRoomMembers"
								type="user-list"
								:selected="sidebar.activeTab.value === SidebarTab.Members"
								:aria-label="t('others.room_members')"
								:title="t('others.room_members')"
								@click="sidebar.toggleTab(SidebarTab.Members)"
							/>
						</template>

						<!-- Thread tab (shown when a thread is selected, never in forum) -->
						<GlobalBarButton
							v-if="room?.getCurrentThreadId() && !room.isForumRoom()"
							type="chat-circle"
							:selected="sidebar.activeTab.value === SidebarTab.Thread"
							:aria-label="t('rooms.thread')"
							:title="t('rooms.thread')"
							@click="sidebar.toggleTab(SidebarTab.Thread)"
						/>

						<!-- Edit room (stewards and admins of public and secured rooms) -->
						<GlobalBarButton
							v-if="canEditRoom"
							type="pencil-simple"
							:selected="sidebar.activeTab.value === SidebarTab.EditRoom"
							:aria-label="t('admin.edit_room')"
							:title="t('admin.edit_room')"
							@click="sidebar.toggleTab(SidebarTab.EditRoom)"
						/>
					</RoomHeaderButtons>
				</div>
			</div>

			<!-- Content row: Timeline + Sidebar -->
			<div class="flex flex-1 overflow-hidden">
				<div class="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
					<RoomTimeline
						v-if="room && !room.isForumRoom()"
						:key="props.id"
						:room="room"
						:event-id-to-scroll="scrollToEventId"
						:last-read-event-id="lastReadEventId"
					/>
					<ForumRoomTimeline
						v-if="room && room.isForumRoom() && !props.topicId"
						:room="room"
					/>
					<ForumPostView
						v-if="room && room.isForumRoom() && props.topicId"
						:room="room"
						:topic-id="props.topicId"
						:event-id-to-scroll="scrollToEventId"
					/>
				</div>

				<!-- Room sidebar (hidden on forum feed unless editing the room, shown on post view) -->
				<RoomSidebar
					v-if="!room?.isForumRoom() || props.topicId || sidebar.activeTab.value === SidebarTab.EditRoom"
					:active-tab="sidebar.activeTab.value"
					:is-mobile="sidebar.isMobile.value ?? false"
				>
					<RoomLibrary
						v-if="sidebar.activeTab.value === SidebarTab.Library && room"
						:room="room"
					/>
					<RoomThread
						v-if="sidebar.activeTab.value === SidebarTab.Thread && room?.getCurrentThreadId()"
						:room="room"
						:scroll-to-event-id="room.getCurrentEvent()?.eventId"
						@scrolled-to-event-id="room.setCurrentEvent(undefined)"
					/>
					<RoomMemberList
						v-if="sidebar.activeTab.value === SidebarTab.Members && room"
						:room="room"
					/>
					<RoomSearch
						v-if="sidebar.activeTab.value === SidebarTab.Search && room"
						:room="room"
						@scroll-to-event-id="onScrollToEventId"
					/>
					<RoomEditPanel
						v-if="sidebar.activeTab.value === SidebarTab.EditRoom && canEditRoom"
						:room-id="props.id"
					/>
				</RoomSidebar>
			</div>
		</template>
		<!-- Not known yet, e.g. opened from the room list as last known before the first sync is in. -->
		<div
			v-else-if="isLoading"
			class="flex h-full w-full items-center justify-center"
		>
			<p
				v-if="!connection.isOn"
				class="text-label-small px-200 text-center opacity-70"
			>
				{{ t('state.room_offline') }}
			</p>
			<InlineSpinner v-else />
		</div>
	</div>
	<!-- Secure room join dialog -->
	<RoomLoginDialog
		v-if="joinSecuredRoom"
		v-model:dialog-open="joinSecuredRoom"
		title="rooms.join_room"
		message="rooms.required_attributes"
		:message-values="[]"
		:secured="true"
	/>
</template>

<script setup lang="ts">
	// Packages
	import { KnownMembership } from 'matrix-js-sdk';
	import { capitalize, computed, onMounted, ref, watch, watchEffect } from 'vue';
	import { useI18n } from 'vue-i18n';
	import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';

	// Components
	import H3 from '@hub-client/components/elements/H3.vue';
	import Icon from '@hub-client/components/elements/Icon.vue';
	import TruncatedText from '@hub-client/components/elements/TruncatedText.vue';
	import AdminContactRoomHeader from '@hub-client/components/rooms/AdminContactRoomHeader.vue';
	import GroupRoomHeader from '@hub-client/components/rooms/GroupRoomHeader.vue';
	import PrivateRoomHeader from '@hub-client/components/rooms/PrivateRoomHeader.vue';
	import RoomEditPanel from '@hub-client/components/rooms/RoomEditPanel.vue';
	import RoomHeaderButtons from '@hub-client/components/rooms/RoomHeaderButtons.vue';
	import RoomLibrary from '@hub-client/components/rooms/RoomLibrary.vue';
	import RoomMemberList from '@hub-client/components/rooms/RoomMemberList.vue';
	import RoomName from '@hub-client/components/rooms/RoomName.vue';
	import RoomSearch from '@hub-client/components/rooms/RoomSearch.vue';
	import RoomSidebar from '@hub-client/components/rooms/RoomSidebar.vue';
	import RoomThread from '@hub-client/components/rooms/RoomThread.vue';
	import RoomTimeline from '@hub-client/components/rooms/RoomTimeline.vue';
	import ForumPostView from '@hub-client/components/rooms/forum/ForumPostView.vue';
	import ForumRoomTimeline from '@hub-client/components/rooms/forum/ForumRoomTimeline.vue';
	import GlobalBarButton from '@hub-client/components/ui/GlobalbarButton.vue';
	import InlineSpinner from '@hub-client/components/ui/InlineSpinner.vue';
	import RoomLoginDialog from '@hub-client/components/ui/RoomLoginDialog.vue';

	// Composables
	import { useContextMenu } from '@hub-client/composables/contextMenu.composable';
	import { useModerationBase } from '@hub-client/composables/moderation/base.composable';
	import { useRoles } from '@hub-client/composables/roles.composable';
	import { useClipboard } from '@hub-client/composables/useClipboard';
	import { SidebarTab, useSidebar } from '@hub-client/composables/useSidebar';

	// Logic
	import { createLogger } from '@hub-client/logic/logging/Logger';
	import { delay } from '@hub-client/logic/utils/common';

	// Models
	import { QueryParameterKey } from '@hub-client/models/constants';
	import { UserRole } from '@hub-client/models/users/TUser';

	import { useConnection } from '@hub-client/stores/connection';
	import { DialogYes, useDialog } from '@hub-client/stores/dialog';
	// Stores
	import { useHubSettings } from '@hub-client/stores/hub-settings';
	import { usePubhubsStore } from '@hub-client/stores/pubhubs';
	import { useRooms } from '@hub-client/stores/rooms';
	import { FeatureFlag, useSettings } from '@hub-client/stores/settings';
	import { useUser } from '@hub-client/stores/user';

	// Passed by the router
	const props = defineProps({
		id: { type: String, required: true },
		topicId: { type: String, default: undefined },
	});

	const logger = createLogger('Room');

	const { t } = useI18n();
	const connection = useConnection();
	const route = useRoute();
	const rooms = useRooms();
	const user = useUser();
	const dialogStore = useDialog();
	const router = useRouter();
	const hubSettings = useHubSettings();
	const { copyCurrentRoomUrl: copyRoomUrl } = useClipboard();
	const { openMenu } = useContextMenu();
	const sidebar = useSidebar();
	const settings = useSettings();
	const roles = useRoles();
	const isMobile = computed(() => settings.isMobileState);

	const pubhubs = usePubhubsStore();
	const { membershipEvents } = useModerationBase();

	const joinSecuredRoom = ref<string | null>(null);
	const scrollToEventId = ref<string>();
	const isLoading = ref(!rooms.roomExists(props.id));
	let updateVersion = 0; // Used to cancel stale update() calls

	// This guarantees that room has a value, so in the template we can safely use room!
	const room = computed(() => {
		let r = rooms.rooms[props.id];
		if (!r) {
			return undefined;
		}
		// The name of the room will be synced later, start with an empty name
		if (r.name === props.id) {
			r.name = '';
		}
		return r;
	});

	const lastReadEventId = computed(() => {
		if (!room.value || !user.userId) return undefined;
		return room.value.getLastVisibleEventId() || room.value.getEventReadUpTo(user.userId) || undefined;
	});

	// Same rule the router applies to the editroom route, limited to rooms that have room details to edit
	const canEditRoom = computed(() => !!room.value && notPrivateRoom() && roles.userHasAccessForRoles([UserRole.Steward, UserRole.Admin], props.id));

	// Check if there are room members to show
	const hasRoomMembers = computed(() => {
		if (!room.value) return false;
		const members = room.value.getStateJoinedMembersIds();
		return members.filter((id) => !id.startsWith('@notices_user:')).length > 0;
	});

	onMounted(async () => {
		// Ensure sidebar is closed instantly when entering a room page
		sidebar.closeInstantly();
		const completed = await update();

		// Handle explicit scroll requests from URL parameter
		const eventIdFromQuery = route.query[QueryParameterKey.EventId] as string | undefined;
		if (eventIdFromQuery) {
			scrollToEventId.value = eventIdFromQuery;
		} else if (rooms.scrollPositions[props.id]) {
			// Fallback to scrollPositions
			scrollToEventId.value = rooms.scrollPositions[props.id];
			// Clear it after reading so it doesn't persist
			delete rooms.scrollPositions[props.id];
		}
		if (completed) isLoading.value = false;
	});

	// Clear thread and search when sidebar is closed
	watch(
		() => sidebar.isOpen.value,
		(isOpen) => {
			// Only clear thread when transitioning from open to closed
			// Skip for forum post view -- it manages its own thread ID via topicId
			if (isOpen === false && room.value && !(room.value.isForumRoom() && props.topicId)) {
				room.value.setCurrentThreadId(undefined);
				sidebar.clearSearchState();
			}
		},
	);

	// Clear search when switching away from Search or Thread tabs
	watch(
		() => sidebar.activeTab.value,
		(tab) => {
			if (tab !== SidebarTab.Search && tab !== SidebarTab.Thread) {
				sidebar.clearSearchState();
			}
		},
	);

	watch(route, async () => {
		// On mobile, always close sidebar when switching rooms
		// On desktop, only close if a thread is open
		if (sidebar.isMobile.value || sidebar.activeTab.value === SidebarTab.Thread) {
			sidebar.closeInstantly();
		}

		// Check for eventId in query param on route change
		const eventIdFromQuery = route.query[QueryParameterKey.EventId] as string | undefined;
		if (eventIdFromQuery) {
			scrollToEventId.value = eventIdFromQuery;
		}
		if (rooms.currentRoom) {
			// Send read receipt for last visible event before leaving
			const lastEventId = rooms.currentRoom.getLastVisibleEventId();
			if (lastEventId && settings.isFeatureEnabled(FeatureFlag.notifications)) {
				const event = rooms.currentRoom.findEventById(lastEventId);
				if (event) {
					pubhubs.sendPrivateReceipt(event, rooms.currentRoom.roomId);
				}
			}
			rooms.currentRoom.setCurrentThreadId(undefined); // reset current thread
			rooms.currentRoom.setCurrentEvent(undefined); // reset current event
		}
		const completed = await update();
		if (completed) isLoading.value = false;
	});

	// Close sidebar instantly before leaving this page
	onBeforeRouteLeave(() => {
		sidebar.closeInstantly();
	});

	async function update(): Promise<boolean> {
		const currentVersion = ++updateVersion;

		// Fast path: room already loaded, or already joined in the SDK (from sliding sync) so it can be
		// built synchronously. Either way, show it immediately without the full-screen loading spinner.
		if (rooms.roomExists(props.id) || rooms.ensureRoomFromSdk(props.id)) {
			isLoading.value = false;
			rooms.changeRoom(props.id);
			hubSettings.hideBar();
			rooms.currentRoom?.initTimeline();
			return currentVersion === updateVersion;
		}

		// Slow path: first visit, need to join and initialize
		isLoading.value = true;

		await rooms.waitForInitialRoomsLoaded();
		if (currentVersion !== updateVersion) return false;

		hubSettings.hideBar();

		// Check locally first; ask the server in case a room joined elsewhere hasn't synced yet
		const userIsMember = rooms.ensureRoomFromSdk(props.id) || (!!user.userId && (await pubhubs.isUserRoomMember(user.userId, props.id)));
		if (currentVersion !== updateVersion) return false;

		if (userIsMember) {
			await rooms.joinRoomListRoom(props.id);
			if (currentVersion !== updateVersion) return false;
		}

		rooms.changeRoom(props.id);

		if (!userIsMember) {
			await rooms.fetchPublicRooms();
			if (currentVersion !== updateVersion) return false;

			const roomIsSecure = rooms.publicRoomIsSecure(props.id);

			if (roomIsSecure) {
				joinSecuredRoom.value = props.id;
				return true;
			}
			const result = await pubhubs.joinRoom(props.id);
			if (result === -1) return true;
		}

		if (!rooms.currentRoom) return true;

		rooms.currentRoom.initTimeline();

		await rooms.fetchPublicRooms();
		return currentVersion === updateVersion;
	}

	async function onScrollToEventId(ev: { eventId: string; threadId?: string }) {
		if (!room.value) return;

		// A forum room has no thread sidebar: a comment lives inside a post, and its threadId is that
		// post (a hit on the post itself has none). Open the post and let ForumPostView highlight it.
		if (room.value.isForumRoom()) {
			const postId = ev.threadId ?? ev.eventId;
			scrollToEventId.value = ev.eventId;
			if (props.topicId !== postId) {
				await router.push({ name: 'room', params: { id: props.id, topicId: postId } });
			}
			return;
		}

		// if there is a threadId and this is a valid id in the room: set the current threadId

		if (ev.threadId && ev.threadId !== ev.eventId) {
			if (!room.value.findEventById(ev.threadId)) {
				try {
					await room.value.loadToEvent({ eventId: ev.threadId });
				} catch {
					logger.error(`Failed to load event ${ev.threadId}`);
				}
			}
			room.value.setCurrentThreadId(ev.threadId);
			sidebar.openTab(SidebarTab.Thread);
		} else {
			room.value.setCurrentThreadId(undefined);
		}
		room.value.setCurrentEvent({ eventId: ev.eventId, threadId: undefined });
		scrollToEventId.value = ev.eventId;
	}
	function notPrivateRoom() {
		if (!room.value) return true;
		return !room.value.isPrivateRoom() && !room.value.isGroupRoom() && !room.value.isAdminContactRoom() && !room.value.isStewardContactRoom();
	}

	const handleKick = async (roomId: string, reason?: string) => {
		const message = reason
			? `${capitalize(t('moderation.removed_from_room'))}\n\n${capitalize(t('moderation.kick_reason'))}: ${reason}`
			: capitalize(t('moderation.removed_from_room'));
		if ((await dialogStore.yesno(message)) !== DialogYes) return;

		await pubhubs.joinRoom(roomId);
		const maxAttempts = 7;
		for (let attempt = 0; attempt < maxAttempts; attempt++) {
			const hasJoinEvent = membershipEvents.value.some((event) => event.content.membership === KnownMembership.Join && event.state_key === user.userId);
			if (hasJoinEvent) {
				router.push({ name: 'room', params: { id: roomId } });
				break;
			}
			await delay(attempt);
		}
	};

	watchEffect(async () => {
		const currentRoom = rooms.currentRoom;
		if (!currentRoom) return;

		// Check if user was banned (red card)
		const hasBanEvent = membershipEvents.value.some(
			(event) => event.content.membership === KnownMembership.Ban && event.state_key === user.userId && event.sender !== event.state_key,
		);

		// Check if user was kicked (removed from room without ban)
		const kickEvent = membershipEvents.value.find(
			(event) => event.content.membership === KnownMembership.Leave && event.state_key === user.userId && event.sender !== event.state_key,
		);

		if (hasBanEvent) {
			// Red card - user is banned, redirect to error page
			router.push({ name: 'error-page', query: { errorKey: 'moderation.red_card_info' } });
		} else if (kickEvent) {
			// Regular kick (remove from room) - show dialog to rejoin with reason
			handleKick(currentRoom.roomId, kickEvent.content.reason);
			router.push({ name: 'home' });
		}
	});
</script>

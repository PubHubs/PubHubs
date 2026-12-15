<template>
	<div
		v-if="user.isLoggedIn && setupReady"
		class="bg-background font-body text-on-surface text-body flex h-screen w-full overflow-hidden"
	>
		<HubSidebar />

		<div
			class="h-full min-w-0 flex-1 overflow-x-hidden"
			:class="isMobile && !hubSettings.isSolo ? 'w-screen' : ''"
			role="document"
		>
			<router-view />
		</div>

		<Dialog
			v-if="dialog.entry"
			:key="dialog.entry.id"
			:entry="dialog.entry"
			@close="dialog.close(dialog.entry.id, $event)"
		/>

		<ContextMenu v-if="!isMobile" />
	</div>
</template>

<script setup lang="ts">
	// Packages
	import { computed, onMounted, ref, watch } from 'vue';
	import { useI18n } from 'vue-i18n';
	import {
		type NavigationFailure,
		NavigationFailureType,
		type RouteParamValue,
		type RouteRecordNameGeneric,
		isNavigationFailure,
		useRouter,
	} from 'vue-router';

	import ContextMenu from '@hub-client/components/elements/ContextMenu.vue';
	// Components
	import Dialog from '@hub-client/components/ui/Dialog.vue';
	import HubSidebar from '@hub-client/components/ui/HubSidebar.vue';

	// Composables
	import { useUnreadAggregate } from '@hub-client/composables/unreadAggregate.composable';
	import { useBackNavigation } from '@hub-client/composables/useBackNavigation';
	import useGlobalScroll from '@hub-client/composables/useGlobalScroll';
	import { useSidebar } from '@hub-client/composables/useSidebar';
	import { useSwipeBack } from '@hub-client/composables/useSwipeBack';

	// Logic
	import { PubHubsInvisibleMsgType, PubHubsMgType } from '@hub-client/logic/core/events';
	// Stores
	import { hubStorage } from '@hub-client/logic/core/hubStorage';
	import { createLogger } from '@hub-client/logic/logging/Logger';
	import { hubId } from '@hub-client/logic/utils/hubId';

	// Models
	import { QueryParameterKey } from '@hub-client/models/constants';

	import { useMatrixService } from '@hub-client/services/matrix.service';

	import { useContextMenuStore } from '@hub-client/stores/contextMenu.store';
	import { useDialog } from '@hub-client/stores/dialog';
	import { type HubInformation } from '@hub-client/stores/hub-settings';
	import { useHubSettings } from '@hub-client/stores/hub-settings';
	import { Message, MessageBoxType, MessageType, useMessageBox } from '@hub-client/stores/messagebox';
	import { usePubhubsStore } from '@hub-client/stores/pubhubs';
	import { useRooms } from '@hub-client/stores/rooms';
	import { FeatureFlag, useSettings } from '@hub-client/stores/settings';
	import { useUser } from '@hub-client/stores/user';
	import { ConditionKind, type IPushRule, PushRuleActionName, PushRuleKind } from '@hub-client/models/matrix/TMatrix';

	const logger = createLogger('App');

	const { locale, availableLocales } = useI18n();
	const router = useRouter();
	const settings = useSettings();
	const hubSettings = useHubSettings();
	const user = useUser();
	const rooms = useRooms();
	const messagebox = useMessageBox();
	const dialog = useDialog();
	const pubhubs = usePubhubsStore();
	const setupReady = ref(false);
	const pendingRouteFromParent = ref<RouteParamValue | null>(null);
	const isMobile = computed(() => settings.isMobileState);

	// Going back is the same action however it is triggered: the global client's back arrow
	// (MessageType.CloseSidebar, below) and a swipe to the right both run back().
	//
	// The gesture is only ours while the hub has something to close, which is exactly when the global
	// client locks its horizontal scroll for us. With nothing left to close it leaves the scroll to
	// the finger, and letting that scroll run is already what back() would do: return to the menu.
	// Handling the swipe in both places at once would have the two race over the same gesture.
	const { canGoBack, back } = useBackNavigation();
	const sidebar = useSidebar();
	const { scrollToEnd } = useGlobalScroll();
	useSwipeBack(back, () => isMobile.value === true && canGoBack.value);

	// A sidebar belongs to the page that opened it. Pages that open one do not all close it again on
	// their way out (ManageRooms and ManageUsers never do, DirectMessage only when leaving to a room),
	// so a tab could stay open behind us: an empty sidebar panel on a page that has no sidebar, and,
	// worse, a canGoBack that stays true and leaves the global client's horizontal scroll locked with
	// nothing left to actually go back to. Closing it here holds that invariant for every page at once.
	// Not on param changes, only on a different page: a forum post opening within the same room route
	// keeps its sidebar.
	watch(
		() => router.currentRoute.value.name,
		() => sidebar.closeInstantly(),
	);

	// The global client cannot see a swipe that happens over the hub iframe, so it does not know
	// whether to let it scroll the hub out of view or to leave it to the hub. Tell it. Sending only
	// starts once the messagebox is connected (see onMounted), before that sendMessage is a no-op.
	watch(canGoBack, (value) => sendBackState(value));

	function sendBackState(value: boolean) {
		messagebox.sendMessage(new Message(MessageType.BackState, value));
	}

	// Aggregate unread state for this hub. The composable hydrates the
	// persisted cache and keeps `unreadState` in sync with unreadCountVersion
	// bumps from the rooms store.
	const { unreadState, setupUnreadAggregateTracking } = useUnreadAggregate();

	/**
	 * When this hub client is running inside the global client it is, by
	 * definition, the currently active hub — its miniclient sibling is in
	 * "linked" mode and does not run its own sync, and just mirrors what we
	 * push to the parent. Fire AggregateUnreadState on every state change.
	 * (Notifications for new messages come from MatrixService.)
	 *
	 * Solo mode is skipped: the messagebox is a no-op there and there's no
	 * parent to forward to. See the "Solo-mode desktop notifications for
	 * hub client" follow-up task.
	 */
	watch(unreadState, (state) => {
		if (hubSettings.isSolo || !hubId) return;
		messagebox.sendMessage(new Message(MessageType.AggregateUnreadState, { hubId, state }));
	});

	onMounted(async () => {
		logger.debug('App.vue onMounted');

		settings.initI18b({ locale: locale, availableLocales: availableLocales });
		// set language when changed
		settings.$subscribe(() => {
			locale.value = settings.getActiveLanguage;
		});

		// Set theme based on settings
		setTheme(settings.getActiveTheme);

		// Watch for theme changes
		watch(
			() => settings.getActiveTheme,
			(newTheme) => {
				setTheme(newTheme);
			},
		);

		// When running solo (no global client wrapper), detect mobile state directly.
		// Otherwise, listen for viewport updates from the global client.
		if (hubSettings.isSolo) {
			settings.startListeningMobile();
		} else {
			window.parent.postMessage({ type: 'viewport-ready' }, '*');
			window.addEventListener('message', handleViewport);
		}

		await startMessageBox();

		hubSettings.fetchHubInfo();

		// check if hash doesn't start with hub,
		// then it is running only the hub-client, so we need to do some checks
		if (!window.location.hash.startsWith('#/hub/')) {
			// With sliding-sync, loading is faster.
			await pubhubs.login();
			// Not awaited: the first aggregate waits for the initial room list, and the UI has nothing to
			// gain from waiting with it — the badge fills in when it resolves.
			void setupUnreadAggregateTracking();
			setupReady.value = true;
			void rooms.fetchPublicRooms();
			void addPushRules();
		}

		if (!user.isLoggedIn) {
			// only needed when loggedIn (then there are user settings to setup)
			setupReady.value = true;
		}

		if (pendingRouteFromParent.value) {
			await navigateFromParent(pendingRouteFromParent.value);
			pendingRouteFromParent.value = null;
		}

		logger.debug('App.vue onMounted done');
	});

	const handleViewport = (e: MessageEvent) => {
		if (e.data?.type === 'viewport-update') {
			settings.isMobileState = e.data.isMobileState;
		}
	};

	async function startMessageBox() {
		// Only the handshake with the app shell provides a storage key; running solo there is none.
		if (hubSettings.isSolo) hubStorage.disable();
		if (!hubSettings.isSolo) {
			messagebox.init(MessageBoxType.Child);
			await messagebox.startCommunication(hubSettings.parentUrl, 'parentFrame', { hubServerUrl: hubSettings.hubUrl });

			// Ask for Hub name etc.
			messagebox.addCallback('parentFrame', MessageType.HubInformation, (message: Message) => {
				hubSettings.initHubInformation(message.content as HubInformation);
			});

			messagebox.addCallback('parentFrame', MessageType.RoomChange, async (message: Message) => {
				//TODO: content from MessageType.RoomChange is roomId? maybe we can rename content to roomId.
				const content = message.content as RouteParamValue;
				if (!setupReady.value || !user.isLoggedIn) {
					pendingRouteFromParent.value = content;
					return;
				}
				await navigateFromParent(content);
			});

			// Listen to event change
			messagebox.addCallback('parentFrame', MessageType.EventChange, (message: Message) => {
				const url = message.content as string;

				const [routePart, queryPart] = url.split('?');

				const params = new URLSearchParams(queryPart);

				const eventId = params.get(QueryParameterKey.EventId);

				if (!eventId) return;

				// Ignore any empty values
				const splitRoutePart: string[] = routePart.split('/').filter(Boolean);

				const roomId = splitRoutePart[splitRoutePart.length - 1];

				// Set the scroll position to event
				rooms.scrollPositions[roomId] = eventId;
			});

			// Listen to global menu change
			messagebox.addCallback('parentFrame', MessageType.BarHide, () => {
				hubSettings.mobileHubMenu = false;
			});

			messagebox.addCallback('parentFrame', MessageType.BarShow, () => {
				hubSettings.mobileHubMenu = true;
			});

			// The mobile back arrow in the global client. Same action as the back swipe, see useBackNavigation.
			messagebox.addCallback('parentFrame', MessageType.CloseSidebar, () => back());

			// Now that the messagebox is connected, give the global client a definitive starting value
			// instead of letting it rely on its own default.
			sendBackState(canGoBack.value);

			// Receive context menu selection from global-client
			messagebox.addCallback('parentFrame', MessageType.ContextMenuSelect, (message: Message) => {
				useContextMenuStore().selectByIndex(message.content as number);
			});

			// Receive context menu close from global-client (mobile)
			messagebox.addCallback('parentFrame', MessageType.ContextMenuClose, () => {
				useContextMenuStore().close();
			});

			// Ask for hubinformation
			messagebox.sendMessage(new Message(MessageType.SendHubInformation));
		}
	}

	async function navigateFromParent(content: RouteParamValue) {
		let navigationResult: NavigationFailure | void | undefined = undefined;
		// If content is a roomId then it has a format that starts with !.
		if (content.startsWith('!')) {
			navigationResult = await router.push({ name: 'room', params: { id: content } });
			// Already in that room.
			if (isNavigationFailure(navigationResult, NavigationFailureType.duplicated)) navigationResult = undefined;
			// On mobile the menu can be in view instead.
			if (!navigationResult) scrollToEnd();
		} else {
			navigationResult = await router.push({ name: content as RouteRecordNameGeneric });
		}

		// FALLBACK to homepage if there is a navigation failure.
		if (navigationResult && isNavigationFailure(navigationResult)) {
			await router.push({ name: 'home' });
		}
	}

	async function addPushRules() {
		const upsertPushRule = async (kind: PushRuleKind, ruleId: string, pushrule: IPushRule) => {
			try {
				await useMatrixService().deletePushRule(kind, ruleId);
			} catch {
				logger.warn('Failed to delete push rule', { kind, ruleId });
			}

			try {
				await useMatrixService().addPushRule(kind, ruleId, pushrule);
			} catch (error) {
				logger.warn('Failed to upsert push rule', { kind, ruleId, error });
			}
		};

		// Add a pushrule to make sure that events that modify a voting widget (poll or date picker) do not trigger unread messages and mentions.
		const votingWidgetPushrule: IPushRule = {
			actions: [],
			conditions: [{ kind: ConditionKind.EventMatch, key: 'type', pattern: PubHubsInvisibleMsgType.VotingWidgetModify }],
			default: false,
			enabled: true,
			rule_id: 'votingwidgetmodify',
		};
		await upsertPushRule(PushRuleKind.Override, 'votingwidgetmodify', votingWidgetPushrule);

		// Ending a videocall only changes how its start message is shown, it must not notify or count as unread
		const videoCallEndedPushrule: IPushRule = {
			actions: [],
			conditions: [{ kind: ConditionKind.EventMatch, key: 'type', pattern: PubHubsInvisibleMsgType.VideoCallEnded }],
			default: false,
			enabled: true,
			rule_id: 'videocallended',
		};
		await upsertPushRule(PushRuleKind.Override, 'videocallended', videoCallEndedPushrule);

		if (settings.isFeatureEnabled(FeatureFlag.whisper)) {
			const whisperNotifyForMePushrule: IPushRule = {
				actions: [PushRuleActionName.Notify],
				conditions: [
					{ kind: ConditionKind.EventMatch, key: 'content.msgtype', pattern: PubHubsMgType.WhisperMessage },
					{ kind: ConditionKind.EventMatch, key: 'content.whisper_to', pattern: user.userId ?? '' },
				],
				default: false,
				enabled: true,
				rule_id: 'whisper_notify_for_me',
			};
			const whisperSuppressPushrule: IPushRule = {
				actions: [],
				conditions: [{ kind: ConditionKind.EventMatch, key: 'content.msgtype', pattern: PubHubsMgType.WhisperMessage }],
				default: false,
				enabled: true,
				rule_id: 'whisper_message',
			};

			// Override rules are evaluated before underride rules. i.e., notification / unread has priority.
			// If there is a unread notification it is show and when there is a whisper only it will only run whisper rule.
			await upsertPushRule(PushRuleKind.Override, 'whisper_notify_for_me', whisperNotifyForMePushrule);
			await upsertPushRule(PushRuleKind.Underride, 'whisper_message', whisperSuppressPushrule);
		}
	}

	function setTheme(theme: string) {
		const html = document.documentElement;
		if (theme === 'dark') {
			html.classList.add('dark');
		} else {
			html.classList.remove('dark');
		}
	}
</script>

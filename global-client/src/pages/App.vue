<template>
	<div
		id="layout-root"
		class="bg-background font-body text-on-surface text-body no-scrollbar flex h-svh w-screen min-w-lg overflow-y-hidden overscroll-none scroll-smooth"
		:class="[
			isIOS ? '' : 'snap-x snap-mandatory',
			// While the hub has something to close, a back swipe belongs to the hub, which closes its
			// sidebar or forum post on it. Take the scroll away from the finger so it cannot scroll the
			// hub out of view instead. Programmatic scrolling (useRootScroll) keeps working, so the hub
			// can still scroll us back to the menu once it has nothing left to close.
			isMobile && global.hubCanGoBack ? 'overflow-x-hidden' : 'overflow-x-auto',
		]"
	>
		<MobileMenu v-if="!(route.name === 'onboarding' || route.name === 'login' || route.name === 'error' || route.name === 'delete-account')" />
		<GlobalBar v-if="!(route.name === 'onboarding' || route.name === 'login' || route.name === 'delete-account')" />

		<router-view
			class="flex h-full shrink-0 overflow-y-auto"
			:class="
				isMobile &&
				!(
					route.name === 'onboarding' ||
					route.name === 'hubs-overview' ||
					route.name === 'login' ||
					route.name === 'error' ||
					route.name === 'delete-account'
				)
					? 'w-[calc(200vw-80px)]!'
					: 'w-[calc(100vw-80px)]! flex-1'
			"
		/>

		<!-- 0-width element for snapping to the end. Only rendered along with the hub iframe (see Hub.vue):
		     until then the layout fits the screen and this snap point coincides with the global bar's, and
		     Chrome may keep it when the hub widens the layout, opening the hub on its page instead of its menu. -->
		<div
			v-if="route.name === 'hub' && hubs.currentHubExists"
			class="w-0 shrink-0 snap-end"
			:class="!isMobile && 'hidden'"
		/>
	</div>

	<Dialog
		v-if="dialog.entry"
		:key="dialog.entry.id"
		:entry="dialog.entry"
		@close="dialog.close(dialog.entry.id, $event)"
	/>

	<!-- Rendered in every viewport: on mobile it shows menus delegated from the hub iframe, on desktop
	     it shows the global bar's own menus (e.g. unpinning a hub). -->
	<ContextMenu />
</template>

<script lang="ts" setup>
	// Packages
	import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
	import { StatusBar, Style } from '@capacitor/status-bar';
	import { computed, onMounted, onUnmounted, watch } from 'vue';
	import { useI18n } from 'vue-i18n';
	import { useRoute, useRouter } from 'vue-router';

	// Components
	import GlobalBar from '@global-client/components/ui/GlobalBar.vue';
	import MobileMenu from '@global-client/components/ui/MobileMenu.vue';

	import ContextMenu from '@hub-client/components/elements/ContextMenu.vue';
	import Dialog from '@hub-client/components/ui/Dialog.vue';

	// Composables
	import useRootScroll from '@global-client/composables/useRootScroll';

	// Logic
	import { initAppLinks } from '@global-client/logic/appLinks';
	import { phc_api } from '@global-client/logic/core/api';
	import { setSystemBarColorNatively } from '@global-client/logic/nativeSystemBars';

	import device from '@hub-client/logic/core/device';
	import { isNetworkError } from '@hub-client/logic/core/networkError';
	import { installOfflineSimulation, onReconnect, registerProbe } from '@hub-client/logic/core/reachability';
	import { createLogger } from '@hub-client/logic/logging/Logger';

	// Stores
	import { useGlobal } from '@global-client/stores/global';
	import { useHubs } from '@global-client/stores/hubs';
	import { useInstallPromptStore } from '@global-client/stores/installPromptPWA';

	import { useDialog } from '@hub-client/stores/dialog';
	import { MessageBoxType, useMessageBox } from '@hub-client/stores/messagebox';
	import { NotificationsPermission, useSettings } from '@hub-client/stores/settings';

	const isMobile = computed(() => settings.isMobileState);
	const isIOS = device.getMobileOS() === 'iOS';
	const logger = createLogger('App');
	const { locale, availableLocales } = useI18n();
	const { scrollToEnd, scrollToStart } = useRootScroll();
	const messagebox = useMessageBox();
	const settings = useSettings();
	const dialog = useDialog();
	const global = useGlobal();
	const installPromptStore = useInstallPromptStore();
	const route = useRoute();
	const router = useRouter();
	const hubs = useHubs();

	// Wrapping the getter inside a computed to trigger the watch function to save any changes in global settings
	const computedGlobalSettings = computed(() => global.getGlobalSettings);

	// Function to initialize settings and language
	async function initializeSettings() {
		logger.info('App.vue onMounted...');

		settings.initI18b({ locale: locale, availableLocales: availableLocales });
		dialog.asGlobal();

		// Set the information needed for the installation prompt for the PWA
		installPromptStore.loadNeverShowAgain();
		installPromptStore.checkConditionsAndSetPrompt();

		window.addEventListener('beforeinstallprompt', (e) => {
			e.preventDefault();
			installPromptStore.setDeferredPrompt(e);
		});

		// Change active language to the user's preferred language
		locale.value = settings.getActiveLanguage;

		// Set language when changed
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

		// Update isMobile state on initial load
		settings.startListeningMobile();

		// Update root scroll state on iframe message
		window.addEventListener('message', (event) => {
			if (event.data?.handleGlobalScroll !== undefined) {
				if (event.data.handleGlobalScroll === 'scrollToStart') {
					scrollToStart();
				} else if (event.data.handleGlobalScroll === 'scrollToEnd') {
					scrollToEnd();
				}
			}
		});

		// A click on a notification asks the service worker to show its hub (see sw.ts)
		navigator.serviceWorker?.addEventListener('message', (event) => {
			const { openHub, roomId } = event.data ?? {};
			if (typeof openHub === 'string') router.push({ name: 'hub', params: { name: openHub, roomId: typeof roomId === 'string' ? roomId : undefined } });
		});

		// Watch for saved state changes and save to backend
		watch(
			computedGlobalSettings,
			() => {
				global.saveGlobalSettings();
			},
			{ deep: true },
		);

		messagebox.init(MessageBoxType.Parent);

		void initAppLinks(router);
		addHubs();
		watchPHCReachability();

		// Watch for changes in the permission for notifications by the user to reflect these changes once the user opens the settings dialog
		if ('permissions' in navigator) {
			navigator.permissions.query({ name: 'notifications' }).then(function (notificationPerm) {
				notificationPerm.onchange = function () {
					if (notificationPerm.state === 'prompt' || notificationPerm.state === 'denied') {
						settings.setNotificationPermission(NotificationsPermission.Deny);
					}
				};
			});
		}

		logger.info('App.vue onMounted done', { language: settings.getActiveLanguage });
	}

	// Function to add hubs (only pinned hubs on startup for lazy loading)
	async function addHubs() {
		try {
			const isLoggedIn = await global.checkLoginAndSettings();
			if (!isLoggedIn) return;
			await global.getPinnedHubsData();
		} catch (error) {
			logger.error('Error adding hubs', { error });
			// Unreachable with nothing cached: the list fills in once PHC is back (watchPHCReachability).
			if (isNetworkError(error)) return;
			router.push({ name: 'error', query: { errorKey: 'errors.no_hubs_found' } });
		}
	}

	/**
	 * When PHC can't be reached the app runs on the copies on this device (see docs/app/offline.md).
	 * Once PHC answers again, reload the settings (merging changes made meanwhile, and storing the
	 * result, see global.finishLogin), and refresh the hub list.
	 */
	function watchPHCReachability() {
		if (import.meta.env.DEV || Capacitor.DEBUG) installOfflineSimulation();
		if (!phc_api) return;
		const phc = phc_api;
		registerProbe(phc.baseURL, () => phc.apiGET(phc.apiURLS.welcome));
		onReconnect(phc.baseURL, async () => {
			await global.checkLoginAndSettings();
		});
		onReconnect(phc.baseURL, addHubs);
	}

	function setTheme(theme: string) {
		const html = document.documentElement;
		const isDark = theme === 'dark';
		html.classList.toggle('dark', isDark);

		// Read after toggling the class above, so this is the background of the theme just applied.
		const themeColor = getComputedStyle(html).getPropertyValue('--surface-background').trim();
		let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
		if (!meta) {
			meta = document.createElement('meta');
			meta.name = 'theme-color';
			document.head.appendChild(meta);
		}
		meta.content = themeColor;

		syncStatusBar(isDark, themeColor);
	}

	// Keeps the native system bars in sync with the app's current theme: on iOS the reserved status bar strip (see capacitor.config.ts plugins.StatusBar.overlaysWebView), on Android the status bar and the navigation bar.
	async function syncStatusBar(isDark: boolean, backgroundColor: string) {
		if (Capacitor.getPlatform() === 'android') {
			// In this order: setStyle resets the colour behind the bars to the theme's window background.
			await SystemBars.setStyle({ style: isDark ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
			await setSystemBarColorNatively(backgroundColor);
			return;
		}
		if (Capacitor.getPlatform() !== 'ios') return;

		await StatusBar.setBackgroundColor({ color: backgroundColor });
		await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
	}

	// Lifecycle hook
	onMounted(initializeSettings);

	onUnmounted(() => {
		settings.stopListeningMobile();
	});
</script>

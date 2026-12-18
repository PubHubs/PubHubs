<template>
	<div class="flex h-full flex-1 flex-col items-center justify-between gap-100 overflow-y-auto md:gap-200">
		<InlineSpinner v-if="global.loggedIn && global.hubsLoading" />
		<div
			ref="pinnedHubsEl"
			class="flex w-full flex-1 flex-col gap-100 overflow-x-hidden p-200"
			@contextmenu="preventNativeContextMenu"
		>
			<div
				v-for="element in shownPinnedHubs"
				:key="element.hubId"
				class="flex h-auto justify-center gap-200"
				:data-hub-id="element.hubId"
				@contextmenu.prevent="openHubContextMenu($event, element)"
			>
				<router-link
					v-slot="{ isActive, href, navigate }"
					custom
					:to="{ name: 'hub', params: { name: element.hubName } }"
				>
					<a
						v-if="global.loggedIn || element.hubId === hubs.currentHubId"
						class="w-full"
						:href="href"
						:aria-current="isActive ? 'true' : undefined"
						:aria-disabled="isActive ? 'true' : undefined"
						@click="
							navigate($event);
							sendToHub();
						"
					>
						<HubMenuHubIcon
							:active="isActive"
							class="text-on-surface"
							:hub-id="element.hubId"
							:pinned="true"
						/>
					</a>
				</router-link>
			</div>
		</div>
		<div
			class="relative h-600 max-h-0 w-full overflow-hidden transition-all duration-300 ease-in-out"
			:class="{ 'max-h-600': isDragging }"
		>
			<div class="absolute grid h-full w-full items-center justify-center">
				<Icon
					:class="[hoverOverHubremoval ? 'text-on-accent-red' : 'text-accent-red']"
					class="p-050 rounded-md"
					type="push-pin-slash"
				/>
			</div>
			<div
				ref="unpinZoneEl"
				class="h-full opacity-0"
				@dragleave="hoverOverHubremoval = false"
				@dragover="hoverOverHubremoval = true"
			></div>
		</div>
	</div>
</template>

<script lang="ts" setup>
	// Packages
	import { useSortable } from '@vueuse/integrations/useSortable';
	import { type SortableEvent } from 'sortablejs';
	import { computed, ref } from 'vue';
	import { useI18n } from 'vue-i18n';

	// Components
	import HubMenuHubIcon from '@global-client/components/ui/HubMenuHubIcon.vue';

	import Icon from '@hub-client/components/elements/Icon.vue';
	// Hub imports
	import InlineSpinner from '@hub-client/components/ui/InlineSpinner.vue';

	// Composables
	import { usePinnedHubs } from '@global-client/composables/pinnedHubs.composable';

	// Models
	import { type MenuItem } from '@hub-client/models/components/contextMenu.models';

	// Stores
	import { type PinnedHub, useGlobal } from '@global-client/stores/global';
	import { useHubs } from '@global-client/stores/hubs';
	import { useToggleMenu } from '@global-client/stores/toggleGlobalMenu';

	import { useContextMenuStore } from '@hub-client/stores/contextMenu.store';

	const global = useGlobal();
	const hubs = useHubs();
	const toggleMenu = useToggleMenu();
	const contextMenu = useContextMenuStore();
	const { t } = useI18n();
	const { unpinHub } = usePinnedHubs();

	const shownPinnedHubs = computed(() => global.pinnedHubs.filter((hub) => hubs.hub(hub.hubId)));

	const isDragging = ref(false);
	const hoverOverHubremoval = ref(false);
	const pinnedHubsEl = ref<HTMLElement | null>(null);
	const unpinZoneEl = ref<HTMLElement | null>(null);
	let dragNextSibling: Node | null = null;

	useSortable(pinnedHubsEl, [], {
		delay: 300,
		delayOnTouchOnly: true,
		ghostClass: 'hub-drag-ghost',
		group: 'hubs',
		touchStartThreshold: 5,
		onEnd: onDragEnd,
		onStart: onDragStart,
		onUpdate: onReorder,
	});
	useSortable(unpinZoneEl, [], { group: 'hubs', onAdd: onDropOnUnpinZone });

	function preventNativeContextMenu(event: Event) {
		// Only prevent the browser's native context menu on touch devices to avoid
		// interfering with the drag delay. Custom context menus can still be triggered.
		if (window.matchMedia('(pointer: coarse)').matches) {
			event.preventDefault();
		}
	}

	function onDragStart(event: SortableEvent) {
		isDragging.value = true;
		dragNextSibling = event.item.nextSibling;
	}

	function onDragEnd() {
		isDragging.value = false;
		hoverOverHubremoval.value = false;
	}

	// Sortable moves the DOM node itself; put it back so Vue renders the list from the store.
	function undoDomMove(event: SortableEvent) {
		event.from.insertBefore(event.item, dragNextSibling);
	}

	function onReorder(event: SortableEvent) {
		const beforeHubId = (event.item.nextElementSibling as HTMLElement | null)?.dataset.hubId;
		undoDomMove(event);
		// By id, not index: pinned hubs that have not loaded yet are not in the DOM.
		global.movePinnedHub(event.item.dataset.hubId!, beforeHubId);
	}

	async function onDropOnUnpinZone(event: SortableEvent) {
		undoDomMove(event);
		hoverOverHubremoval.value = false;
		await unpinHub(event.item.dataset.hubId!);
	}

	function sendToHub() {
		toggleMenu.hideMenuAndSendToHub();
	}

	// Right-clicking a hub offers "Unpin" as a discoverable alternative to the drag-to-trash gesture.
	function openHubContextMenu(event: MouseEvent, hub: PinnedHub) {
		const items: MenuItem[] = [{ label: t('dialog.hub_unpin_title'), icon: 'push-pin-slash', isDelicate: true, onClick: () => unpinHub(hub.hubId) }];
		contextMenu.open(items, event.clientX, event.clientY);
	}
</script>

// Packages
import { computed, ref, shallowRef } from 'vue';

// Models
import { type TSearchResult } from '@hub-client/models/search/TSearch';

// Stores
import { type Room } from '@hub-client/stores/rooms';
import { useSettings } from '@hub-client/stores/settings';

export enum SidebarTab {
	DirectMessage = 'dm',
	EditRoom = 'edit-room',
	Library = 'library',
	ManageReport = 'manage-report',
	ManageRoom = 'manage-room',
	ManageUser = 'manage-user',
	Members = 'members',
	NewDM = 'newdm',
	None = 'none',
	Search = 'search',
	Thread = 'thread',
}

const activeTab = ref<SidebarTab>(SidebarTab.None);
const selectedDMRoom = shallowRef<Room | null>(null);
// User shown in the member-details panel (Members tab). null = member list view.
const selectedMemberId = ref<string | null>(null);
// File shown in the file-details panel (Library tab). null = file list view.
const selectedLibraryFileId = ref<string | null>(null);
const LAST_DM_ROOM_KEY = 'pubhubs_lastDMRoomId';
const lastDMRoomId = ref<string | null>(sessionStorage.getItem(LAST_DM_ROOM_KEY));
const skipTransition = ref(false);
const skipNextRestore = ref(false);

// Search state persisted across tab switches (Search <-> Thread)
const searchTerm = ref('');
const searchResults = ref<TSearchResult[]>([]);
const searched = ref(false);
const isSearching = ref(false);

export function useSidebar() {
	const settings = useSettings();
	const isMobile = computed(() => settings.isMobileState);

	// Sidebar visibility
	const isOpen = computed(() => activeTab.value !== SidebarTab.None);

	// Open room specific tab
	function openTab(tab: SidebarTab) {
		// Switching tabs returns the Members and Library tabs to their list views.
		selectedMemberId.value = null;
		selectedLibraryFileId.value = null;
		activeTab.value = tab;
	}

	// Open the member-details panel for a user in the Members tab (e.g. from a message bubble).
	function openMemberProfile(userId: string) {
		activeTab.value = SidebarTab.Members;
		selectedMemberId.value = userId;
	}

	// Close sidebar
	function close() {
		activeTab.value = SidebarTab.None;
		selectedDMRoom.value = null;
		selectedMemberId.value = null;
		selectedLibraryFileId.value = null;
	}

	// Clear last DM room ID and skip next restore (prevents auto-restore on next DM page visit)
	function clearLastDMRoom() {
		lastDMRoomId.value = null;
		sessionStorage.removeItem(LAST_DM_ROOM_KEY);
		skipNextRestore.value = true;
		// Reset flag after component has fully mounted and all restore attempts are done
		setTimeout(() => {
			skipNextRestore.value = false;
		}, 500);
	}

	// Toggle between open/closed for a specific tab
	function toggleTab(tab: SidebarTab) {
		if (activeTab.value === tab) {
			// If already on this tab, close the sidebar
			close();
		} else {
			// Open or switch to the requested tab
			openTab(tab);
		}
	}

	// Open a DM room in the sidebar
	function openDMRoom(room: Room) {
		selectedDMRoom.value = room;
		lastDMRoomId.value = room.roomId;
		sessionStorage.setItem(LAST_DM_ROOM_KEY, room.roomId);
		activeTab.value = SidebarTab.DirectMessage;
	}

	// Restore DM sidebar state - used when returning to DM page
	// Opens last viewed DM room, or most recent if no history
	function restoreDMRoom(sortedRooms: Room[]) {
		// Skip restore if explicitly requested (e.g., when clicking DM menu button)
		if (skipNextRestore.value) {
			return;
		}

		// If already showing a DM room, keep it
		if (activeTab.value === SidebarTab.DirectMessage && selectedDMRoom.value) {
			return;
		}

		// Try to restore last viewed DM room
		if (lastDMRoomId.value) {
			const lastRoom = sortedRooms.find((r) => r.roomId === lastDMRoomId.value);
			if (lastRoom) {
				openDMRoom(lastRoom);
				return;
			}
		}

		// Fall back to most recent conversation
		if (sortedRooms.length > 0) {
			openDMRoom(sortedRooms[0]);
		}
	}

	// Close sidebar for room pages
	function closeForRoomPage() {
		activeTab.value = SidebarTab.None;
		selectedDMRoom.value = null;
		selectedMemberId.value = null;
		selectedLibraryFileId.value = null;
	}

	// Close sidebar instantly without animation (used during navigation)
	function closeInstantly() {
		skipTransition.value = true;
		activeTab.value = SidebarTab.None;
		selectedDMRoom.value = null;
		selectedMemberId.value = null;
		selectedLibraryFileId.value = null;
		// Reset the flag after a tick so subsequent operations animate normally
		setTimeout(() => {
			skipTransition.value = false;
		}, 0);
	}

	function clearSearchState() {
		searchTerm.value = '';
		searchResults.value = [];
		searched.value = false;
		isSearching.value = false;
	}

	return {
		activeTab: computed(() => activeTab.value),
		selectedDMRoom: computed(() => selectedDMRoom.value),
		lastDMRoomId: computed(() => lastDMRoomId.value),
		skipTransition: computed(() => skipTransition.value),
		searchTerm,
		searchResults,
		searched,
		isSearching,
		isOpen,
		isMobile,
		selectedMemberId,
		selectedLibraryFileId,
		openTab,
		openMemberProfile,
		close,
		clearLastDMRoom,
		clearSearchState,
		toggleTab,
		openDMRoom,
		restoreDMRoom,
		closeForRoomPage,
		closeInstantly,
	};
}

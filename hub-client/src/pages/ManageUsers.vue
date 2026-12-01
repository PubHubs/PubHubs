<template>
	<div class="flex h-full w-full flex-col overflow-hidden">
		<div
			class="border-on-surface-disabled/25 flex h-1000 shrink-0 items-center justify-between border-b-2 px-400"
			:class="isMobile ? 'pl-700' : 'pl-400'"
		>
			<div class="flex w-fit items-center gap-150 overflow-hidden">
				<Icon type="user-gear" />
				<H3 class="font-headings text-h3 text-on-surface font-semibold">
					{{ t('menu.admin_tools_users') }}
				</H3>
			</div>
			<div class="flex items-center gap-100" />
		</div>

		<div class="flex flex-1 overflow-hidden">
			<div
				id="manage-users-container"
				class="h-full min-w-0 flex-1 overflow-x-hidden overflow-y-auto"
				:class="isMobile ? 'py-150' : 'py-200'"
			>
				<FilterableList
					v-if="!showUserInRoomForm || !selectedUserById"
					:filter-keys="['displayname', 'name']"
					:items="hubUsers as unknown as Array<Record<string, unknown>>"
					:chip-filters="[{ label: t('rooms.admin_badge'), predicate: (item) => asUserAccount(item).admin }]"
					:placeholder="$t('others.search_users')"
					:empty-text="$t('others.empty_users')"
					sortby="displayname"
				>
					<template #actions> </template>
					<template #filtered="{ items }">
						<div
							class="flex flex-col gap-200"
							:class="isMobile ? 'px-150' : 'grid grid-cols-[1fr_1fr_auto] gap-x-0 gap-y-0'"
						>
							<div
								v-if="!isMobile"
								class="contents"
							>
								<div class="text-on-surface-dim border-surface-base border-b px-200 py-100 text-sm font-semibold">
									{{ t('admin.name') }}
								</div>
								<div class="text-on-surface-dim border-surface-base border-b px-200 py-100 text-sm font-semibold">
									{{ t('others.userId') }}
								</div>
								<div class="text-on-surface-dim border-surface-base border-b px-200 py-100 text-sm font-semibold">
									{{ t('rooms.admin_badge') }}
								</div>
							</div>
							<TableRow
								v-for="(item, idx) in items"
								:key="asUserAccount(item).name"
								:odd="idx % 2 === 0"
								:selected="selectedUserById === asUserAccount(item).name"
								@click="selectUser(asUserAccount(item).name, asUserAccount(item).displayname)"
							>
								<UserListCard
									:user-id="asUserAccount(item).name"
									:display-name="displayNameWithSuffix(asUserAccount(item))"
									:avatar-url="user.userAvatar(asUserAccount(item).name)"
									:is-admin="asUserAccount(item).admin"
								/>
							</TableRow>
						</div>
					</template>
				</FilterableList>
				<EditUserForm
					v-else
					:administrator="currentAdministrator"
					:user-id="selectedUserById!"
					@close="closeUserInRoomForm"
					@select-room="toggleUserSidebar"
				/>
				<DisclosureRequestForm
					v-if="showAskDisclosureAttrsForm && selectedUser"
					:user="selectedUser"
					@close="closeAskDisclosureForm"
				/>
			</div>
			<RoomSidebar
				:active-tab="sidebar.activeTab.value"
				:is-mobile="isMobile"
			>
				<ManageUserSidebar
					:user-id="selectedUserById ?? ''"
					:display-name="selectedUserDisplayName ?? ''"
					:administrator="currentAdministrator"
					:is-admin="isAdmin"
					@edit="openUserInRoomForm"
					@disclose="openDisclosureForSelectedUser"
				/>
			</RoomSidebar>
		</div>
	</div>
</template>

<script lang="ts" setup>
	// Packages
	import { computed } from 'vue';
	import { useI18n } from 'vue-i18n';

	// Components
	import H3 from '@hub-client/components/elements/H3.vue';
	import Icon from '@hub-client/components/elements/Icon.vue';
	import EditUserForm from '@hub-client/components/forms/EditUserForm.vue';
	import DisclosureRequestForm from '@hub-client/components/rooms/DisclosureRequestForm.vue';
	import RoomSidebar from '@hub-client/components/rooms/RoomSidebar.vue';
	import TableRow from '@hub-client/components/rooms/TableRow.vue';
	import UserListCard from '@hub-client/components/rooms/UserListCard.vue';
	import FilterableList from '@hub-client/components/ui/FilterableList.vue';
	import ManageUserSidebar from '@hub-client/components/ui/ManageUserSidebar.vue';

	// Composables
	import { useManageUsers } from '@hub-client/composables/useManageUsers';
	import { useSidebar } from '@hub-client/composables/useSidebar';

	// Stores
	import { useSettings } from '@hub-client/stores/settings';
	import { useUser } from '@hub-client/stores/user';

	const { t } = useI18n();
	const settings = useSettings();
	const sidebar = useSidebar();
	const isMobile = computed(() => settings.isMobileState);
	const user = useUser();

	const {
		hubUsers,
		selectedUserById,
		selectedUserDisplayName,
		showUserInRoomForm,
		showAskDisclosureAttrsForm,
		selectedUser,
		isAdmin,
		currentAdministrator,
		displayNameWithSuffix,
		asUserAccount,
		openDisclosureForSelectedUser,
		closeAskDisclosureForm,
		selectUser,
		openUserInRoomForm,
		closeUserInRoomForm,
		toggleUserSidebar,
	} = useManageUsers();
</script>

<template>
	<div class="relative flex h-full flex-col overflow-y-hidden py-200">
		<SidebarHeader :title="form?.title" />

		<!-- Keyed on the room so switching rooms with the panel open reloads the form -->
		<EditRoomForm
			:id="roomId"
			:key="roomId"
			ref="form"
			:in-sidebar="true"
			@close="sidebar.close()"
		/>

		<FloatingActionButton
			v-if="canManageRooms"
			class="absolute right-200 bottom-1000"
			icon="sliders-horizontal"
			:label="t('menu.admin_tools_rooms')"
			@click="router.push({ name: 'manage-rooms' })"
		/>
	</div>
</template>

<script lang="ts" setup>
	// Packages
	import { computed, useTemplateRef } from 'vue';
	import { useI18n } from 'vue-i18n';
	import { useRouter } from 'vue-router';

	// Components
	import FloatingActionButton from '@hub-client/components/elements/FloatingActionButton.vue';
	import EditRoomForm from '@hub-client/components/rooms/EditRoomForm.vue';
	import SidebarHeader from '@hub-client/components/ui/SidebarHeader.vue';

	// Composables
	import { useRoles } from '@hub-client/composables/roles.composable';
	import { useSidebar } from '@hub-client/composables/useSidebar';

	// Props
	defineProps<{
		roomId: string;
	}>();

	const { t } = useI18n();
	const roles = useRoles();
	const router = useRouter();
	const sidebar = useSidebar();

	// Same hub-wide check the router applies to the manage-rooms route
	const canManageRooms = computed(() => roles.userIsHubStewardOrHigher());

	const form = useTemplateRef('form');
</script>

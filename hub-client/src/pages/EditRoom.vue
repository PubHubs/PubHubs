<template>
	<HeaderFooter
		bg-bar-low="bg-background"
		bg-bar-medium="bg-surface-base"
	>
		<template #header>
			<div
				class="flex h-full items-center gap-150"
				:class="isMobile ? 'pl-400' : 'pl-200'"
			>
				<Icon :type="form?.isSecured ? 'shield' : 'chats-circle'" />
				<H3 class="text-on-surface flex">
					<TruncatedText class="font-headings font-semibold">{{ form?.title }}</TruncatedText>
				</H3>
			</div>
		</template>

		<EditRoomForm
			:id="id"
			ref="form"
			@close="router.back()"
		/>
	</HeaderFooter>
</template>

<script lang="ts" setup>
	// Packages
	import { computed, useTemplateRef } from 'vue';

	// Components
	import H3 from '@hub-client/components/elements/H3.vue';
	import Icon from '@hub-client/components/elements/Icon.vue';
	import TruncatedText from '@hub-client/components/elements/TruncatedText.vue';
	import EditRoomForm from '@hub-client/components/rooms/EditRoomForm.vue';
	import HeaderFooter from '@hub-client/components/ui/HeaderFooter.vue';

	// Logic
	import { router } from '@hub-client/logic/core/router';

	// Stores
	import { useSettings } from '@hub-client/stores/settings';

	// Props
	defineProps<{
		id: string;
	}>();

	const settings = useSettings();

	const isMobile = computed(() => settings.isMobileState);

	const form = useTemplateRef('form');
</script>

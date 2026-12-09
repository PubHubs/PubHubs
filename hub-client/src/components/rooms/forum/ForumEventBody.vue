<template>
	<div class="w-full pt-200 break-words whitespace-pre-line">
		{{ description }}
	</div>
</template>

<script setup lang="ts">
	import { computed } from 'vue';

	import { type PHEVENT } from '@hub-client/models/events/PHEvent';

	const props = defineProps<{
		event: PHEVENT;
	}>();

	const description = computed(() => {
		if (props.event.event.content?.ph_topic_body) return props.event.event.content.ph_topic_body;
		if (props.event.event.content?.description) return props.event.event.content.description;
		return '';
	});
</script>

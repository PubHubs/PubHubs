<template>
	<span
		class="truncate"
		:class="`${textColor(color(user?.userId ?? ''))}`"
		:title="displayname"
		>{{ displayname }}</span
	>
	<span class="text-label-small mt-050 text-nowrap">{{ filters.extractPseudonym(user?.userId ?? '') }}</span>
</template>

<script lang="ts" setup>
	// Packages
	import { computed } from 'vue';

	// Composables
	import { useUserColor } from '@hub-client/composables/useUserColor';

	// Logic
	import filters from '@hub-client/logic/core/filters';

	// Stores
	import { useMatrixService } from '@hub-client/services/matrix.service';
	import { type User as MatrixUser } from '@hub-client/models/matrix/TMatrix';

	const props = defineProps({
		userId: {
			type: String,
			required: true,
		},
	});

	const { color, textColor } = useUserColor();

	const matrixService = useMatrixService();
	const user = computed(getMatrixUser);
	const displayname = computed(getDisplayName);

	function getMatrixUser(): MatrixUser | undefined {
		return matrixService.getUser(props.userId) ?? undefined;
	}

	function getDisplayName(): string {
		if (!user.value) return '';
		return user.value.displayName as string;
	}
</script>

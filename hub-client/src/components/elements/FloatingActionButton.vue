<template>
	<button
		:aria-disabled="disabled ? 'true' : undefined"
		:aria-label="label"
		:class="[buttonClass, sizeClass]"
		:disabled="disabled"
		:title="title ?? label"
		class="focus:outline-accent-primary rounded-base flex shrink-0 cursor-pointer items-center justify-center font-medium transition-all duration-150 ease-in-out hover:opacity-75 focus:outline-3 active:scale-95 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
		type="button"
		@click="handleClick"
	>
		<Icon
			:type="icon"
			size="sm"
		/>
	</button>
</template>

<script setup lang="ts">
	import { computed } from 'vue';

	import Icon from '@hub-client/components/elements/Icon.vue';

	const props = withDefaults(
		defineProps<{
			label: string;
			color?: string;
			disabled?: boolean;
			icon?: string;
			// sm sits inline, e.g. in a table row, instead of floating over the page
			size?: 'md' | 'sm';
			title?: string;
		}>(),
		{
			color: 'primary',
			disabled: false,
			icon: 'add',
			size: 'md',
			title: undefined,
		},
	);

	const emit = defineEmits<{
		(e: 'click', evt: MouseEvent): void;
	}>();

	const colorClass: Record<string, string> = {
		primary: 'bg-accent-blue-interactive text-on-accent-blue',
		error: 'text-on-accent-red bg-accent-red-interactive',
		steward: 'bg-accent-purple-interactive text-on-accent-purple',
		yellow: 'bg-accent-yellow-interactive text-on-accent-yellow',
	};

	const sizeClasses: Record<string, string> = {
		md: 'z-50 h-600 w-600 shadow-lg',
		sm: 'h-500 w-500 shadow-sm',
	};

	const buttonClass = computed(() => colorClass[props.color] ?? colorClass['primary']);
	const sizeClass = computed(() => sizeClasses[props.size]);

	function handleClick(evt: MouseEvent) {
		if (props.disabled) {
			evt.preventDefault();
			evt.stopPropagation();
			return;
		}
		emit('click', evt);
	}
</script>

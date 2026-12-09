<template>
	<div
		v-click-outside="close"
		data-testid="react-mini-popup"
	>
		<EmojiPicker
			v-if="emojiPanel"
			@emoji-selected="
				sendReactEvent($event);
				close();
			"
		/>
		<div
			v-else
			class="group bg-surface-elevated py-050 relative flex flex-wrap items-center gap-200 rounded-full border px-100"
			role="group"
			:aria-label="$t('message.quick_reactions')"
		>
			<button
				v-for="item in defaultEmojis"
				:key="item"
				type="button"
				class="cursor-pointer rounded-md transition-transform duration-150 hover:scale-125 focus-visible:scale-125"
				:aria-label="$t('message.react_with', { emoji: item })"
				@click="
					sendReactEvent(item);
					close();
				"
			>
				{{ item }}
			</button>
			<button
				type="button"
				class="text-on-surface-dim hover:bg-accent-primary hover:text-on-accent-primary p-050 relative flex cursor-pointer items-center justify-center rounded-md transition-all duration-300 ease-in-out hover:w-fit"
				:aria-label="$t('message.more_reactions')"
				:title="$t('message.more_reactions')"
				@click.stop="openEmojiPanel()"
			>
				<Icon type="plus" />
			</button>
		</div>
	</div>
</template>

<script lang="ts" setup>
	import { ref } from 'vue';

	import Icon from '@hub-client/components/elements/Icon.vue';
	// Components
	import EmojiPicker from '@hub-client/components/ui/EmojiPicker.vue';

	import type PHRoom from '@hub-client/models/rooms/PHRoom';

	import { useUser } from '@hub-client/stores/user';

	const props = defineProps<{ eventId: string; room: PHRoom }>();
	const emit = defineEmits<{ (e: 'emojiSelected', emoji: string): void; (e: 'closePanel'): void }>();
	const user = useUser();
	const emojiPanel = ref(false);

	// Default emojis to show in the panel.
	const defaultEmojis = ['👍', '🎉', '😂', '😮', '😢', '👏'];

	function openEmojiPanel() {
		emojiPanel.value = true;
	}

	function sendReactEvent(emoji: string) {
		// Don't send same emoji on same event by the same user.
		if (checkIfSameReactExists(emoji)) return;
		emit('emojiSelected', emoji);
	}

	function close() {
		emit('closePanel');
	}

	// Matrix throws an error if same event is sent twice. Also this avoids unnecessary request sent to matrix.
	function checkIfSameReactExists(emoji: string): boolean {
		const reactEvents = props.room.getReactEventsFromTimeLine();
		return reactEvents.some(
			(event) =>
				event.getContent()['m.relates_to']?.event_id === props.eventId &&
				event.getContent()['m.relates_to']?.key === emoji &&
				event.sender === user.userId,
		);
	}
</script>

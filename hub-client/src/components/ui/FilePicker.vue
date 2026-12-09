<template>
	<div id="filePickerContainer">
		<!-- overflow-clip, not overflow-hidden: a scroll container here would stop the bar from sticking -->
		<div
			v-if="displayFile"
			class="overflow-clip"
		>
			<!-- Sticky with an opaque backing, so the remove button stays in view when the message input scrolls -->
			<div class="rounded-t-base bg-surface-base sticky top-0 z-10">
				<div class="rounded-t-base bg-accent-blue/10 border-accent-blue flex h-500 items-center justify-between gap-100 border-b px-200">
					<div class="flex min-w-0 items-center gap-100">
						<Icon
							class="text-accent-blue shrink-0"
							size="sm"
							type="file"
						/>
						<span class="text-accent-blue text-label-small shrink-0">{{ $t(displayFile.label) }}</span>
						<span class="text-on-surface-dim text-label-small truncate">
							{{ displayFile.name }}
							<template v-if="displayFile.size">({{ filters.formatBytes(displayFile.size, 2) }})</template>
						</span>
					</div>
					<div class="flex items-center gap-100">
						<Icon
							type="arrows-clockwise"
							class="text-accent-blue shrink-0 hover:cursor-pointer"
							size="sm"
							@click.stop="openFile"
						/>
						<button
							type="button"
							class="shrink-0 hover:cursor-pointer"
							@click="displayFile.onRemove()"
						>
							<Icon
								class="text-accent-blue"
								size="sm"
								type="x"
							/>
						</button>
					</div>
				</div>
			</div>
			<div
				v-if="displayFile.previewUrl && displayFile.isImage"
				class="flex justify-center px-200 pt-100 pb-200"
			>
				<img
					:src="displayFile.previewUrl"
					class="max-h-3000 max-w-full rounded-lg"
					alt="selected file is being previewed"
				/>
			</div>
			<div class="mt-050 flex justify-center">
				<div class="text-on-surface-dim text-label">
					{{ displayFile.name }}
					<template v-if="displayFile.size">({{ filters.formatBytes(displayFile.size, 2) }})</template>
				</div>
			</div>
		</div>
		<input
			ref="elFileInput"
			type="file"
			:accept="allTypes.join(',')"
			class="attach-file"
			data-testid="file-input"
			hidden
			@change="uploadFileTemporary($event)"
			@cancel="messageInput.cancelFileUpload()"
		/>
	</div>
</template>

<script setup lang="ts">
	import { type PropType, computed, onBeforeUnmount, ref, watch } from 'vue';

	import Icon from '@hub-client/components/elements/Icon.vue';

	import { useMatrixFiles } from '@hub-client/composables/useMatrixFiles';

	import { BlobManager } from '@hub-client/logic/core/blobManager';
	import filters from '@hub-client/logic/core/filters';
	import { type useMessageInput } from '@hub-client/logic/messageInput';
	import { type MsgType } from '@hub-client/models/matrix/TMatrix';

	const props = defineProps({
		messageInput: {
			type: Object as PropType<ReturnType<typeof useMessageInput>>,
			required: true,
		},
		uploadOwnershipTransferred: {
			type: Boolean,
			default: false,
		},
		submitButton: {
			type: Boolean,
			default: false,
		},
	});

	const emit = defineEmits<{
		uploadFile: [blobManager: BlobManager | undefined];
	}>();

	const { allTypes, imageTypes } = useMatrixFiles();

	const uri = ref<BlobManager>();
	const elFileInput = ref<HTMLInputElement | null>(null);

	interface DisplayFile {
		name: string;
		size?: number;
		isImage: boolean;
		previewUrl?: string;
		label: string;
		onRemove: () => void;
	}

	const displayFile = computed<DisplayFile | null>(() => {
		if (props.messageInput.state.fileAdded) {
			return {
				name: props.messageInput.state.fileAdded.name,
				size: props.messageInput.state.fileAdded.size,
				isImage: imageTypes.includes(props.messageInput.state.fileAdded.type),
				previewUrl: uri.value?.url,
				label: 'file.upload_file',
				onRemove: removeFile,
			};
		}
		if (props.messageInput.state.editingExistingFile) {
			const ef = props.messageInput.state.editingExistingFile;
			return {
				name: ef.filename,
				size: ef.size,
				isImage: isImageFile(ef),
				previewUrl: ef.previewUrl,
				label: 'file.upload_file',
				onRemove: removeExistingFile,
			};
		}
		if (props.messageInput.state.sharedFile) {
			const sf = props.messageInput.state.sharedFile;
			return {
				name: sf.filename,
				size: sf.size,
				isImage: isImageFile(sf),
				previewUrl: sf.previewUrl,
				label: 'file.from_library',
				onRemove: removeSharedFile,
			};
		}
		return null;
	});

	function isImageFile(file: { mimetype?: string; msgtype: MsgType }): boolean {
		return imageTypes.includes(file.mimetype ?? '');
	}

	// FilePicker starts as owner of the blob URL and can transfer ownership to parent.
	const ownsBlobMemory = ref(true);

	watch(
		() => props.uploadOwnershipTransferred,
		(transferred) => {
			if (transferred) {
				ownsBlobMemory.value = false;
			}
		},
	);

	watch(
		() => props.messageInput.state.fileAdded,
		(file) => {
			if (file && !uri.value?.url) {
				if (ownsBlobMemory.value) {
					uri.value?.revoke();
				}
				uri.value = new BlobManager(file);
				ownsBlobMemory.value = true;
			}
		},
	);

	onBeforeUnmount(() => {
		if (ownsBlobMemory.value) {
			uri.value?.revoke();
		}
	});

	function openFile() {
		elFileInput.value?.click();
	}

	// openFile accessible for parent
	defineExpose({
		openFile,
	});

	function removeFile() {
		if (ownsBlobMemory.value) {
			uri.value?.revoke();
		}
		props.messageInput.setFileAdded(null);
		emit('uploadFile', undefined);
	}

	function removeExistingFile() {
		props.messageInput.removeExistingFile();
		emit('uploadFile', undefined);
	}

	function removeSharedFile() {
		props.messageInput.removeSharedFile();
		emit('uploadFile', undefined);
	}

	function uploadFileTemporary(event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		const choosenFile = target.files && target.files[0];
		if (choosenFile) {
			// Revoke previous URL only if FilePicker still owns it.
			if (ownsBlobMemory.value) {
				uri.value?.revoke();
			}
			// Once the file has been selected from the filesystem.
			// Set props to be passed to the component.
			props.messageInput.setFileAdded(choosenFile);
			uri.value = new BlobManager(choosenFile);
			ownsBlobMemory.value = true;
			props.messageInput.activateSendButton();
			if (elFileInput.value) {
				elFileInput.value.value = '';
			}
		}
		emit('uploadFile', uri.value);
	}
</script>

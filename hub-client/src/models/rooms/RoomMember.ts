// Composables
import { type IStateEvent, type RoomMember as MatrixRoomMember, type RoomMemberEventContent } from '../matrix/TMatrix';

import { useMatrixFiles } from '@hub-client/composables/useMatrixFiles';

export type RoomMemberStateEvent = IStateEvent & { content: RoomMemberEventContent };

export default class RoomMember {
	private matrixRoomMember: MatrixRoomMember;

	public _avatarUrl?: string | null;

	constructor(matrixRoomMember: MatrixRoomMember) {
		this.matrixRoomMember = matrixRoomMember;
		this.updateAvatarUrl();
	}

	//#region Getters and setters
	public get userId(): string {
		return this.matrixRoomMember.userId;
	}

	public get name(): string {
		return this.matrixRoomMember.name;
	}

	public get avatarUrl(): string | undefined | null {
		return this._avatarUrl;
	}

	//#endregion

	/**
	 * Since this creates a blob of the avatar, do not use it multiple times without revoking the created blob inbetween
	 */
	private async updateAvatarUrl(): Promise<void> {
		const matrixFiles = useMatrixFiles();
		const avatarMxcUrl = this.matrixRoomMember.getMxcAvatarUrl();

		if (!avatarMxcUrl) {
			// Revoke old blob URL if it exists
			if (this._avatarUrl?.startsWith('blob:')) {
				URL.revokeObjectURL(this._avatarUrl);
			}
			this._avatarUrl = null;
			return;
		}

		const avatarUrl = await matrixFiles.getAuthorizedMediaUrl(avatarMxcUrl);

		if (!avatarUrl) {
			throw new Error('Failed to retrieve avatar URL.');
		}

		// Revoke old blob URL before replacing
		if (this._avatarUrl?.startsWith('blob:')) {
			URL.revokeObjectURL(this._avatarUrl);
		}

		this._avatarUrl = avatarUrl;
	}
}

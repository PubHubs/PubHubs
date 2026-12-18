// Logic
import { api_synapse } from '@hub-client/logic/core/api';

// Models
import { type TSecuredRoom, type TSecuredRoomPublicMetadata } from '@hub-client/models/rooms/TSecuredRoom';

class SecuredRoomService {
	/** Needs Admin token. */
	static async fetchAll() {
		return await api_synapse.apiGET<Array<TSecuredRoom>>(api_synapse.apiURLS.securedRooms);
	}

	/** Needs Admin token. */
	static async create(room: TSecuredRoom) {
		return await api_synapse.apiPOST<TSecuredRoom>(api_synapse.apiURLS.securedRooms, room);
	}

	/** Needs Admin token. */
	static async delete(roomId: string) {
		return await api_synapse.apiDELETE<{ deleted: string }>(`${api_synapse.apiURLS.securedRooms}?room_id=${encodeURIComponent(roomId)}`);
	}

	/** Full room including allow-list values. Needs Steward token (power level 50+). */
	static async fetchFull(roomId: string) {
		return await api_synapse.apiGET<TSecuredRoom>(`${api_synapse.apiURLS.stewardSecuredRooms}?room_id=${encodeURIComponent(roomId)}`);
	}

	/** Needs Steward token (power level 50+). */
	static async update(room: TSecuredRoom) {
		return await api_synapse.apiPUT<{ modified: string }>(api_synapse.apiURLS.stewardSecuredRooms, room);
	}

	/** Needs Steward token (power level 50+). */
	static async removeAllUsers(roomId: string) {
		return await api_synapse.apiPOST(`${api_synapse.apiURLS.stewardSecuredRooms}/remove_users`, { room_id: roomId });
	}

	static async fetchPublicMetadata(roomId: string) {
		// The endpoint returns the metadata as a JSON-encoded string
		const json = await api_synapse.apiGET<string>(`${api_synapse.apiURLS.securedRoomPublicMetadata}?room_id=${encodeURIComponent(roomId)}`);
		return JSON.parse(json) as TSecuredRoomPublicMetadata;
	}

	static async fetchNoticeUserId() {
		return await api_synapse.apiGET<string>(api_synapse.apiURLS.notice);
	}
}

export { SecuredRoomService };

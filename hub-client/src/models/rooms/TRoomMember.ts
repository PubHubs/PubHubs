// Models
import { type TUser } from '@hub-client/models/users/TUser';

export type TRoomMember = {
	rawDisplayName: string;
	membership?: string;
	user?: TUser;
	userId: string;
};

// Synapse admin API room members response
export type RoomMembers = {
	members: string[];
	total: number;
};

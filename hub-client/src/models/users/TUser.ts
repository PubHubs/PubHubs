type TUser = {
	userId: string;
	rawDisplayName?: string;
};

type TUserAccount = {
	name: string; // This is the userId, a bit strange that synapse calls it name here.
	user_type: string | null;
	is_guest: boolean;
	admin: boolean;
	deactivated: boolean;
	shadow_banned: boolean;
	displayname: string;
	avatar_url: string;
	creation_ts: number;
	approved: boolean;
	erased: boolean;
	last_seen_ts: number | null;
	locked: boolean;
};

type TUserAccountList = {
	users: TUserAccount[];
	next_token: string;
	total: number;
};

enum UserRole {
	Admin = 'Admin',
	Steward = 'Steward',
	Expert = 'Expert',
	User = 'User',
}

enum UserPowerLevel {
	Admin = 100,
	Steward = 50,
	Expert = 25,
	User = 0,
}

// Actions that the user can carry out
enum UserAction {
	Invite = 'Invite',
	AdminPanel = 'AdminPanel',
	StewardPanel = 'StewardPanel',
	MessageAdmin = 'MessageAdmin',
	MessageSteward = 'MessageSteward',
	RoomAnnouncement = 'RoomAnnouncement',
	Kick = 'Kick',
	Ban = 'Ban',
	Timeout = 'Timeout',
	VerifyMessage = 'VerifyMessage',
}

const UserRoleActionsOwn = {
	[UserRole.User]: [UserAction.MessageSteward],
	[UserRole.Expert]: [UserAction.VerifyMessage],
	[UserRole.Steward]: [UserAction.StewardPanel, UserAction.RoomAnnouncement, UserAction.Kick, UserAction.Ban, UserAction.Timeout],
	[UserRole.Admin]: [UserAction.Invite, UserAction.AdminPanel],
} as Record<UserRole, UserAction[]>;

const roleHierarchy: UserRole[] = [UserRole.User, UserRole.Expert, UserRole.Steward, UserRole.Admin];

// Each role gets its own actions plus all actions of roles below it
const UserRoleActions = Object.fromEntries(
	roleHierarchy.map((role, index) => {
		const inherited = roleHierarchy.slice(0, index).flatMap((r) => UserRoleActionsOwn[r]);
		const combined = [...new Set([...inherited, ...UserRoleActionsOwn[role]])];
		return [role, combined];
	}),
) as Record<UserRole, UserAction[]>;

type TUserJoinedRooms = {
	joined_rooms: string[];
	total: number;
};

type AccessToken = {
	access_token: string;
};

// A user's power level in one room, next to the hub admin's own
type UserRoomPermission = {
	room_id: string;
	room_name: string;
	room_pl: number;
	public: boolean;
	admin_permission: number;
};

export { AccessToken, TUser, TUserAccount, TUserAccountList, UserRole, UserPowerLevel, UserAction, UserRoleActions, TUserJoinedRooms, UserRoomPermission };

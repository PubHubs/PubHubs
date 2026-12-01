// Packages
import { ClientPrefix, MatrixError, Method } from 'matrix-js-sdk';

// Models
import { type TExpertProfileContent } from '@hub-client/models/events/TExpertEvent';

// Stores
import { usePubhubsStore } from '@hub-client/stores/pubhubs';

// Custom profile fields (MSC4133, spec v1.16). Unlike account data, other users on the hub can read these.
const PROFILE_FIELD_EXPERT_PROFILE = 'nl.pubhubs.expert_profile';
const PROFILE_FIELD_USER_DESCRIPTION = 'nl.pubhubs.user_description';

// A few short paragraphs; Synapse caps a whole profile at 64 KiB, so this leaves plenty of room for other fields.
const USER_DESCRIPTION_MAX_LENGTH = 500;

const useProfileFields = () => {
	const pubhubsStore = usePubhubsStore();

	/**
	 * Fetches one custom profile field from the server.
	 *
	 * Goes to the endpoint directly instead of through getExtendedProfileProperty, which writes every fetched
	 * profile into the IndexedDB store and serves it from there forever after, so later edits would never show.
	 *
	 * @returns undefined when the user has not set the field
	 */
	const getProfileField = async <T>(userId: string, key: string): Promise<T | undefined> => {
		try {
			const response = await pubhubsStore.client.http.authedRequest<Record<string, unknown>>(
				Method.Get,
				`/profile/${encodeURIComponent(userId)}/${encodeURIComponent(key)}`,
				undefined,
				undefined,
				{ prefix: ClientPrefix.V3 },
			);
			return response[key] as T | undefined;
		} catch (error) {
			if (error instanceof MatrixError && error.errcode === 'M_NOT_FOUND') return undefined;
			throw error;
		}
	};

	const setMyProfileField = async (key: string, value: unknown): Promise<void> => {
		await pubhubsStore.client.setExtendedProfileProperty(key, value);
	};

	const getExpertProfile = (userId: string) => getProfileField<TExpertProfileContent>(userId, PROFILE_FIELD_EXPERT_PROFILE);

	const setMyExpertProfile = (profile: TExpertProfileContent) => setMyProfileField(PROFILE_FIELD_EXPERT_PROFILE, profile);

	const getUserDescription = (userId: string) => getProfileField<string>(userId, PROFILE_FIELD_USER_DESCRIPTION);

	const setMyUserDescription = (description: string) => setMyProfileField(PROFILE_FIELD_USER_DESCRIPTION, description);

	return {
		getExpertProfile,
		getUserDescription,
		setMyExpertProfile,
		setMyUserDescription,
	};
};

export { USER_DESCRIPTION_MAX_LENGTH, useProfileFields };

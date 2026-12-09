// Packages
// Models
import { type TExpertProfileContent } from '@hub-client/models/events/TExpertEvent';
import { MatrixError } from '@hub-client/models/matrix/TMatrix';

// Services
import { useMatrixService } from '@hub-client/services/matrix.service';

// Custom profile fields (MSC4133, spec v1.16). Unlike account data, other users on the hub can read these.
const PROFILE_FIELD_EXPERT_PROFILE = 'nl.pubhubs.expert_profile';
const PROFILE_FIELD_USER_DESCRIPTION = 'nl.pubhubs.user_description';

// A few short paragraphs; Synapse caps a whole profile at 64 KiB, so this leaves plenty of room for other fields.
const USER_DESCRIPTION_MAX_LENGTH = 500;

const useProfileFields = () => {
	/**
	 * Fetches one custom profile field from the server.
	 *
	 * @returns undefined when the user has not set the field
	 */
	const getProfileField = async <T>(userId: string, key: string): Promise<T | undefined> => {
		try {
			const response = await useMatrixService().getProfileProperty(userId, key);
			return response[key] as T | undefined;
		} catch (error) {
			if (error instanceof MatrixError && error.errcode === 'M_NOT_FOUND') return undefined;
			throw error;
		}
	};

	const setMyProfileField = async (key: string, value: unknown): Promise<void> => {
		await useMatrixService().setProfileProperty(key, value);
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

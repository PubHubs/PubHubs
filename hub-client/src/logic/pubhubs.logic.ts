// Models
import { EventTimeline, EventType, type Room as MatrixRoom } from '@hub-client/models/matrix/TMatrix';
import { RoomType } from '@hub-client/models/rooms/TBaseRoom';

const getRoomType = (matrixRoom: MatrixRoom): string => {
	let roomType: string = RoomType.PH_MESSAGES_DEFAULT;

	try {
		const state = matrixRoom.getLiveTimeline().getState(EventTimeline.FORWARDS);
		const createEvt = state?.getStateEvents(EventType.RoomCreate, '') ?? null;
		if (createEvt?.getContent && createEvt.getContent()?.type) {
			roomType = createEvt.getContent().type ?? roomType;
		}
	} catch {
		// Ignore for now
	}

	return roomType;
};

// Exports
export { getRoomType };

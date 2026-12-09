import { type ScrollPosition } from '../constants';

// Timeline current event, used in emits and search to scroll to specific event
export type TCurrentEvent = {
	eventId: string;
	threadId?: string | undefined;
	position?: ScrollPosition;
};

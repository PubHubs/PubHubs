import { RelationType } from '../constants';
import {
	type EventStatus,
	type IContent,
	type IEvent,
	type IThreadBundledRelationship,
	type MatrixEvent,
	type Room as MatrixRoom,
	type Thread,
} from '../matrix/TMatrix';

import { Events } from '@hub-client/logic/core/events';

import TRoomThread from '@hub-client/models/thread/RoomThread';

import { useRooms } from '@hub-client/stores/rooms';

/**
 * Wrapper for events used in the timeline and the threads
 * Adapts events to PubHubs format
 * includes threadinfo
 */
class PHEvent {
	// ! Keep the matrixEvent private
	private matrixEvent: MatrixEvent;

	private roomId: string;
	private _thread: TRoomThread;
	private rooms = useRooms();
	private eventsHandler: Events = new Events();
	private _isDeleted: boolean = false;

	public constructor({ matrixEvent, roomId, inThread = false }: { matrixEvent: MatrixEvent; roomId: string; inThread?: boolean }) {
		this.matrixEvent = matrixEvent;
		this.roomId = roomId;

		this._thread = new TRoomThread(this.roomId, this.matrixEvent.getId()!, undefined);

		// calls eventhandler to adapt event to PubHubs event
		this.eventsHandler.eventRoomTimeline(this.matrixEvent, false);

		if (!inThread) {
			this.loadThread();
		}
	}

	get id(): string | undefined {
		return this.matrixEvent.getId();
	}

	/** The raw event as received; content is not decrypted and edits are not applied, unlike getContent(). */
	get event(): Partial<IEvent> {
		return this.matrixEvent.event;
	}

	/** Content with decryption and edits applied. */
	getContent<T extends IContent = IContent>(): T {
		return this.matrixEvent.getContent<T>();
	}

	get type(): string {
		return this.matrixEvent.getType();
	}

	get sender(): string | undefined {
		return this.matrixEvent.getSender();
	}

	get timestamp(): number {
		return this.matrixEvent.getTs();
	}

	/** Timestamp by this device's clock, which avoids clock skew with the server. */
	get localTimestamp(): number {
		return this.matrixEvent.localTimestamp;
	}

	get isRedacted(): boolean {
		return this.matrixEvent.isRedacted();
	}

	/** Send status of a local echo; null once the server has the event. */
	get status(): EventStatus | null {
		return this.matrixEvent.status;
	}

	get threadRootId(): string | undefined {
		return this.matrixEvent.threadRootId;
	}

	/** Id of the thread the SDK has placed this event in; unlike threadRootId, undefined until that thread is loaded. */
	get threadId(): string | undefined {
		return this.matrixEvent.getThread()?.id;
	}

	/** Reply count the server bundled with a thread root, for threads this client has not loaded. */
	get bundledThreadCount(): number | undefined {
		return this.matrixEvent.getServerAggregatedRelation<IThreadBundledRelationship>('m.thread')?.count;
	}

	/** Redacts the way the SDK does, which sets unsigned.redacted_because. */
	markRedacted(redaction: PHEvent, room: MatrixRoom): void {
		this.matrixEvent.makeRedacted(redaction.matrixEvent, room);
	}

	/** A fresh wrapper around the same event, to re-run the content transform after an in-place edit. */
	rewrap(): PHEvent {
		return new PHEvent({ matrixEvent: this.matrixEvent, roomId: this.roomId });
	}

	createMatrixThread(room: MatrixRoom): Thread {
		return room.createThread(this.id!, this.matrixEvent, undefined, true);
	}

	get thread() {
		return this._thread;
	}

	set isDeleted(value: boolean) {
		this._isDeleted = value;
	}

	get isDeleted(): boolean {
		return this._isDeleted;
	}

	get isThreadRoot(): boolean {
		return this.matrixEvent.isThreadRoot;
	}

	get isThreadEvent(): boolean {
		return this.matrixEvent.getContent()[RelationType.RelatesTo]?.[RelationType.RelType] === RelationType.Thread;
	}

	get threadEventThreadroot(): string | undefined {
		return this.matrixEvent.getContent()[RelationType.RelatesTo]?.[RelationType.EventId];
	}

	/**
	 * This is not reactive! Use the array in rooms.ts for reactivity
	 */
	get threadLength(): number {
		return this._thread.length;
	}

	get latestThreadEventTimestamp(): number {
		// Fall back to the event's own timestamp if there are no replies yet
		return this._thread?.lastEventTimeStamp ?? this.matrixEvent.getTs();
	}

	isEventInThread(eventId: string): boolean {
		return this._thread?.findEventById(eventId) !== undefined;
	}

	loadThread() {
		const room = this.rooms.room(this.roomId);
		if (!room) return;
		const eventId = this.matrixEvent.event.event_id;
		if (!eventId) return;
		const thread = room.getMatrixThread(eventId);
		if (thread) {
			this._thread.setMatrixThread(thread);
		}
	}
}

export { PHEvent as PHEVENT };
